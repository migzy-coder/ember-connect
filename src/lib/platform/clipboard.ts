/** Clipboard is a platform concern; unavailable browsers simply return false. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
