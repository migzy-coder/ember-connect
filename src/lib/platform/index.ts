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
  pause(): void;
  resume(): void;
  stop(): Promise<Blob>;
  cancel(): void;
  /** Live input level per band (0..1), read every frame to draw the waveform. */
  levels(bands: number): number[];
}

export function createWebRecorder(): AudioRecorder {
  let rec: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Uint8Array<ArrayBuffer> | null = null;
  const release = () => {
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close();
    ctx = null;
    analyser = null;
  };
  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.start();
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      ctx.createMediaStreamSource(stream).connect(analyser);
      buf = new Uint8Array(analyser.frequencyBinCount);
    },
    pause() {
      if (rec?.state === "recording") rec.pause();
    },
    resume() {
      if (rec?.state === "paused") rec.resume();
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
      if (rec && rec.state !== "inactive") rec.stop();
      release();
    },
    levels(bands) {
      if (!analyser || !buf || rec?.state !== "recording") return Array.from({ length: bands }, () => 0);
      analyser.getByteFrequencyData(buf);
      // Voice sits in the lower part of the spectrum; spread bands over it.
      const usable = Math.floor(buf.length * 0.6);
      const per = Math.max(1, Math.floor(usable / bands));
      return Array.from({ length: bands }, (_, i) => {
        let sum = 0;
        for (let j = 0; j < per; j++) sum += buf?.[i * per + j] ?? 0;
        return Math.min(1, sum / per / 200);
      });
    },
  };
}

/** Light tap feedback where the device supports it (Android). iOS web has no haptics API, so nothing happens there. */
export function haptic(kind: "light" | "success" | "warning" = "light") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try { navigator.vibrate(kind === "light" ? 8 : kind === "success" ? [10, 40, 18] : [20, 60, 20]); } catch { /* Restricted browsers still get visual press feedback. */ }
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
