function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

let activeTokenProvider: (() => Promise<string | null>) | null = null;
let activeDeviceId: string | null = null;

export function setPushContext(getToken: (() => Promise<string | null>) | null, deviceId: string | null) {
  activeTokenProvider = getToken;
  activeDeviceId = deviceId;
}

export async function ensurePushSubscription(
  getToken = activeTokenProvider,
  deviceId = activeDeviceId,
): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted" ||
    !getToken ||
    !deviceId
  ) {
    return false;
  }
  try {
    const token = await getToken();
    if (!token) return false;

    const keyRes = await fetch("/api/push/vapid-key");
    if (!keyRes.ok) return false;
    const { configured, publicKey } = (await keyRes.json()) as { configured?: boolean; publicKey?: string | null };
    if (!configured || !publicKey) return false;

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = subscription.toJSON();
    const p256dh = json.keys?.["p256dh"];
    const auth = json.keys?.["auth"];
    if (!json.endpoint || !p256dh || !auth) return false;

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        deviceId,
        endpoint: json.endpoint,
        keys: { p256dh, auth },
      }),
    });
    return res.ok;
  } catch (error) {
    console.warn("Web push subscription skipped", error);
    return false;
  }
}
