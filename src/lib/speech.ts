type SpeechResult = { transcript: string };
type SpeechRecognitionEvent = { resultIndex: number; results: ArrayLike<ArrayLike<SpeechResult>> };
type SpeechRecognizer = {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start(): void; abort(): void;
};

export function transcribeVoice(onText: (text: string) => void, onEnd: () => void, onError: (message: string) => void): () => void {
  const host = window as unknown as { SpeechRecognition?: new () => SpeechRecognizer; webkitSpeechRecognition?: new () => SpeechRecognizer };
  const Speech = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!Speech) { onError("Voice transcription is not supported in this browser. Try Chrome or type the reminder."); return () => {}; }
  const recognition = new Speech();
  recognition.lang = navigator.language || "en-US";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => { const result = event.results[event.resultIndex]?.[0]?.transcript; if (result) onText(result); };
  recognition.onerror = () => onError("We couldn’t hear that clearly. Try again or type the reminder.");
  recognition.onend = onEnd;
  recognition.start();
  return () => recognition.abort();
}
