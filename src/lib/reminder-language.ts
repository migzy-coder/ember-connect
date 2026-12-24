export interface ParsedReminder { title: string; at: Date; sourceText: string; }

/** Small deterministic parser for common phrases; a richer language model can replace this adapter later. */
export function parseReminderText(input: string, now = new Date()): ParsedReminder | null {
  const text = input.trim();
  if (!text) return null;
  const target = new Date(now);
  let consumed = "";
  const relative = text.match(/\bin\s+(\d+)\s+(minutes?|mins?|hours?|hrs?|days?|weeks?)\b/i);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = (relative[2] ?? "").toLowerCase();
    const ms = /min/.test(unit) ? 60_000 : /hour|hr/.test(unit) ? 3_600_000 : /week/.test(unit) ? 604_800_000 : 86_400_000;
    target.setTime(target.getTime() + amount * ms); consumed = relative[0];
  } else {
    const dateWord = text.match(/\b(today|tonight|tomorrow|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i);
    if (dateWord) {
      consumed = dateWord[0];
      if (/tomorrow|tonight/i.test(consumed)) target.setDate(target.getDate() + 1);
      if (/next/i.test(consumed)) {
        const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
        const wanted = dayNames.indexOf((consumed.split(/\s+/)[1] ?? "").toLowerCase());
        target.setDate(target.getDate() + ((wanted - target.getDay() + 7) % 7 || 7));
      }
      target.setHours(/tonight/i.test(consumed) ? 20 : 9, 0, 0, 0);
    }
  }
  const clock = text.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? text.match(/\bat\s+(\d{1,2}):(\d{2})\b/i);
  if (clock) {
    let hour = Number(clock[1]);
    const minute = Number(clock[2] ?? 0);
    const meridiem = clock[3]?.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    target.setHours(hour, minute, 0, 0);
    consumed += `${consumed ? " " : ""}${clock[0]}`;
  }
  if (!consumed) return null;
  if (target <= now && !relative && !/today/i.test(consumed)) target.setDate(target.getDate() + 1);
  if (target <= now) return null;
  const title = text.replace(consumed, "").replace(/\s+/g, " ").replace(/\b(remind me to|remind me|please)\b/ig, "").trim().replace(/[,.!?]+$/, "");
  return { title: title || text, at: target, sourceText: text };
}
