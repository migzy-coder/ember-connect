/**
 * Platform adapters. One frontend runs on Web/PWA, Tauri (Windows .exe) and Capacitor (Android/iOS).
 * Screens depend on these interfaces only; each platform supplies its own implementation.
 */
export type Platform = "web" | "ios-pwa" | "android" | "windows";

export function detectPlatform(): Platform {
  if (typeof window === "undefined") return "web";
  const w = window as unknown as Record<string, unknown>;
  if (w["__TAURI_INTERNALS__"]) return "windows";
  if (w["Capacitor"]) return "android";
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  if (/iphone|ipad/i.test(navigator.userAgent) && standalone) return "ios-pwa";
  return "web";
}

export interface AudioRecorder {
  start(): Promise<void>;
  stop(): Promise<Blob>;
  cancel(): void;
}

export function createWebRecorder(): AudioRecorder {
  let rec: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let stream: MediaStream | null = null;
  const release = () => stream?.getTracks().forEach((t) => t.stop());
  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.start();
    },
    stop() {
      return new Promise((resolve) => {
        if (!rec) return resolve(new Blob());
        rec.onstop = () => {
          release();
          resolve(new Blob(chunks, { type: rec?.mimeType ?? "audio/webm" }));
        };
        rec.stop();
      });
    },
    cancel() {
      rec?.stop();
      release();
    },
  };
}

export interface Device {
  id: string;
  name: string;
  platform: Platform;
  lastSync: string;
  online: boolean;
}

/** Placeholder until the sync backend exists: pairing codes are short-lived and never contain tokens. */
export function createPairingCode(): { code: string; expiresAt: number } {
  const code = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join("");
  return { code, expiresAt: Date.now() + 5 * 60_000 };
}
