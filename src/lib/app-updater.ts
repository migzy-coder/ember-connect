export type UpdateCheckResult =
  | { status: "up-to-date"; message: string }
  | { status: "updated"; message: string }
  | { status: "error"; message: string };

export async function checkForNativeDesktopUpdate(promptUser = true): Promise<boolean> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return false;
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return false;
  if (promptUser && !window.confirm(`Ember ${update.version} is ready to install. Update now?`)) {
    return false;
  }
  await update.downloadAndInstall();
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
  return true;
}

export async function checkForAppUpdate(fr = false): Promise<UpdateCheckResult> {
  try {
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      const installingNative = await checkForNativeDesktopUpdate(true);
      if (installingNative) {
        return { status: "updated", message: fr ? "Mise à jour en cours…" : "Installing update…" };
      }
      window.location.reload();
      return { status: "updated", message: fr ? "Actualisation…" : "Refreshing…" };
    }

    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        await registration.update();
        if (registration.installing || registration.waiting) {
          registration.waiting?.postMessage({ type: "SKIP_WAITING" });
          window.location.reload();
          return { status: "updated", message: fr ? "Nouvelle version installée." : "New version installed." };
        }
      }
    }

    return {
      status: "up-to-date",
      message: fr ? "Vous utilisez déjà la dernière version." : "You’re already on the latest version.",
    };
  } catch {
    return {
      status: "error",
      message: fr ? "Impossible de vérifier les mises à jour." : "Could not check for updates right now.",
    };
  }
}
