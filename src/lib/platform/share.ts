import { copyText } from './clipboard';
import type { yearStats } from '../catch-rules';
export async function shareText(title: string, text: string): Promise<string> {
  if (navigator.share) { try { await navigator.share({ title, text }); return 'Shared'; } catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return ''; } }
  return await copyText(text) ? 'Copied to clipboard' : 'Sharing is unavailable';
}
export async function downloadRecap(stats: ReturnType<typeof yearStats>) {
  const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1350;
  const c = canvas.getContext('2d'); if (!c) throw new Error('Download is unavailable.');
  const style = getComputedStyle(document.documentElement);
  c.fillStyle = style.getPropertyValue('--welcome-paper'); c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = style.getPropertyValue('--welcome-ink'); c.font = 'bold 60px system-ui'; c.fillText('ember', 90, 130);
  c.font = '30px system-ui'; c.fillText(`${stats.year} · My year in catches`, 90, 220);
  c.font = 'bold 220px system-ui'; c.fillText(String(stats.total), 90, 520);
  c.font = '42px system-ui'; c.fillText('thoughts worth keeping', 90, 600);
  c.font = '38px system-ui';
  [`${stats.ideas} ideas caught`, `${stats.bugs} bugs captured`, `${stats.completed} catches completed`, `${stats.photos} photo catches`].forEach((line, i) => c.fillText(line, 90, 760 + i * 90));
  c.font = '28px system-ui'; c.fillText('ember-note-bridge.lovable.app', 90, 1250);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')); if (!blob) throw new Error('Download failed.');
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `ember-${stats.year}-recap.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
