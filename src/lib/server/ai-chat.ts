import { createClerkClient, verifyToken } from "@clerk/backend";
import { jsonResponse } from "./db";

type Env = {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

export interface AiChatAction {
  kind: "none" | "update_note" | "create_note";
  title?: string;
  body?: string;
  type?: "idea" | "bug" | "other";
  status?: "active" | "pending" | "completed" | "archived";
  reminderAt?: string;
  recurrenceFrequency?: "daily" | "weekly" | "monthly" | "none";
  recurrenceInterval?: number;
  deviceId?: string;
}

export interface AiChatResult {
  reply: string;
  action: AiChatAction;
}

type ChatMessage = { role: "user" | "assistant"; text: string };
type NotePayload = {
  id?: string;
  title?: string;
  body?: string;
  type?: string;
  status?: string;
  reminder?: { at?: string; device?: string; deviceId?: string; recurrence?: { frequency?: string; interval?: number } };
  photoDataUrl?: string;
};

function parseDataImage(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  if (match[2]!.length > 3_500_000) return null;
  return { mimeType: match[1]!, data: match[2]! };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, limit = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = rateBuckets.get(key);
  if (!cur || now > cur.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

async function authorizeUser(request: Request, env: Env, origin: string): Promise<string | null> {
  if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY) return null;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (bearer) {
    try {
      const verified = await verifyToken(bearer, { secretKey: env.CLERK_SECRET_KEY });
      return verified.sub;
    } catch {
      /* Fall through to session cookie verification. */
    }
  }
  try {
    const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY, publishableKey: env.CLERK_PUBLISHABLE_KEY });
    const auth = await clerk.authenticateRequest(request, { acceptsToken: "session_token", authorizedParties: [origin] });
    return auth.isAuthenticated ? (auth.toAuth().userId ?? "session") : null;
  } catch {
    return null;
  }
}

export async function handleAiChat(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return jsonResponse({ error: "Request not allowed." }, 403);
  if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY) return jsonResponse({ error: "Sign-in is not available right now." }, 503);

  const userId = await authorizeUser(request, env, origin);
  if (!userId) return jsonResponse({ error: "Please sign in to talk with Ember AI." }, 401);
  if (!checkRateLimit(userId)) return jsonResponse({ error: "Too many AI requests. Please wait a minute." }, 429);
  if (!env.GEMINI_API_KEY) return jsonResponse({ error: "Ember AI is not configured yet." }, 503);

  let input: {
    messages?: ChatMessage[];
    note?: NotePayload | null;
    nowIso?: string;
    devices?: Array<{ id: string; name: string; kind: string }>;
  };
  try {
    input = (await request.json()) as typeof input;
  } catch {
    return jsonResponse({ error: "Invalid request." }, 400);
  }

  const messages = Array.isArray(input.messages) ? input.messages.slice(-16) : [];
  if (!messages.length) return jsonResponse({ error: "Write a message first." }, 400);

  const note = input.note ?? null;
  const nowIso = typeof input.nowIso === "string" ? input.nowIso : new Date().toISOString();
  const devicesText = Array.isArray(input.devices)
    ? input.devices.map((d) => `${d.id} (${d.name}, ${d.kind})`).join(", ")
    : "phone (This device)";

  const contextSummary = note
    ? `Selected catch:\n- ID: ${note.id ?? ""}\n- Title: ${note.title ?? ""}\n- Type: ${note.type ?? "other"}\n- Status: ${note.status ?? "active"}\n- Body:\n${(note.body ?? "").slice(0, 4000)}\n- Current reminder: ${
        note.reminder?.at ? `${note.reminder.at} on ${note.reminder.device ?? note.reminder.deviceId ?? "device"}${note.reminder.recurrence ? ` (repeats every ${note.reminder.recurrence.interval ?? 1} ${note.reminder.recurrence.frequency})` : ""}` : "none"
      }`
    : "No existing catch selected — user is starting a new topic or creating a new catch.";

  const systemText = [
    "You are Ember AI, a practical, thoughtful assistant inside the Ember catch & reminders app.",
    "Capabilities:",
    "1. Analyze text, code snippets, bugs, ideas, or attached images directly and give concrete ideas, fixes, next steps, or breakdowns — do NOT just ask questions.",
    "2. Have a natural back-and-forth conversation about the selected catch or a new topic.",
    "3. Regulate catches & reminders when the user asks (or when clearly helpful and agreed): set action.kind to 'update_note' (when a catch is selected) or 'create_note' (when creating a new catch). Otherwise set action.kind to 'none'.",
    `Current local/UTC reference time: ${nowIso}. Available devices: ${devicesText}.`,
    "When setting reminderAt, output a valid ISO-8601 timestamp in the future.",
    "When regulating frequency, set recurrenceFrequency ('daily' | 'weekly' | 'monthly' | 'none') and recurrenceInterval (integer >= 1).",
    "Return valid JSON matching the schema.",
    "",
    contextSummary,
  ].join("\n");

  const contents = messages.map((m, idx) => {
    const parts: Array<Record<string, unknown>> = [{ text: m.text.slice(0, 4000) }];
    if (idx === 0 && m.role === "user") {
      const img = parseDataImage(note?.photoDataUrl);
      if (img) parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });

  const models = [...new Set([env.GEMINI_MODEL, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter((m): m is string => Boolean(m)))];
  let upstream: Response | null = null;
  for (const model of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemText }] },
          contents,
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 1024,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              required: ["reply", "action"],
              properties: {
                reply: { type: "STRING" },
                action: {
                  type: "OBJECT",
                  required: ["kind"],
                  properties: {
                    kind: { type: "STRING", enum: ["none", "update_note", "create_note"] },
                    title: { type: "STRING" },
                    body: { type: "STRING" },
                    type: { type: "STRING", enum: ["idea", "bug", "other"] },
                    status: { type: "STRING", enum: ["active", "pending", "completed", "archived"] },
                    reminderAt: { type: "STRING" },
                    recurrenceFrequency: { type: "STRING", enum: ["daily", "weekly", "monthly", "none"] },
                    recurrenceInterval: { type: "INTEGER" },
                    deviceId: { type: "STRING" },
                  },
                },
              },
            },
          },
        }),
      });
      upstream = res;
      if (res.ok || (res.status !== 404 && res.status !== 400)) break;
    } catch (error) {
      console.error("Gemini chat request failed for", model, error);
    }
  }

  if (!upstream) {
    return jsonResponse({ error: "Ember AI couldn’t connect right now. Try again shortly." }, 503);
  }
  if (!upstream.ok) {
    console.error("Gemini chat returned status", upstream.status);
    return jsonResponse(
      { error: upstream.status === 429 ? "AI rate limit reached. Try again in a moment." : `Ember AI returned ${upstream.status}. Check your Gemini API key.` },
      upstream.status === 429 ? 429 : 503,
    );
  }

  try {
    const result = (await upstream.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = result.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";
    const parsed = JSON.parse(text) as AiChatResult;
    if (!parsed || typeof parsed.reply !== "string") throw new Error("Invalid AI JSON");
    return jsonResponse({
      reply: parsed.reply.trim(),
      action: parsed.action?.kind ? parsed.action : { kind: "none" },
    });
  } catch (error) {
    console.error("Could not parse Gemini chat response", error);
    return jsonResponse({ error: "Ember AI returned an unexpected response. Try again." }, 502);
  }
}
