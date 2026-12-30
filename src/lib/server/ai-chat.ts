import { createClerkClient, verifyToken } from "@clerk/backend";
import { consumeAiDailyQuota, getAppFlags, getAppPlanSettings, getUserControl } from "./app-config-store";
import { jsonResponse, type D1DatabaseLike } from "./db";
import { generateAiJson, hasAnyAiKey, type AiProviderEnv } from "./ai-provider";

type Env = AiProviderEnv & {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  EMBER_DB?: D1DatabaseLike;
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

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const guestBuckets = new Map<string, { count: number; resetAt: number }>();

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

function checkGuestQuota(key: string, limit = 4, windowMs = 86_400_000): boolean {
  const now = Date.now();
  const cur = guestBuckets.get(key);
  if (!cur || now > cur.resetAt) {
    guestBuckets.set(key, { count: 1, resetAt: now + windowMs });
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

  const [flags, planSettings] = await Promise.all([
    getAppFlags(env.EMBER_DB),
    getAppPlanSettings(env.EMBER_DB),
  ]);
  if (!flags.aiEnabled) {
    return jsonResponse({ error: "Ember AI is currently paused by the administrator." }, 503);
  }

  const userId = await authorizeUser(request, env, origin);
  if (userId) {
    const control = await getUserControl(env.EMBER_DB, userId);
    if (control.suspended) {
      return jsonResponse({ error: "Your account is currently suspended. Contact support." }, 403);
    }
    if (!checkRateLimit(userId)) return jsonResponse({ error: "Too many AI requests. Please wait a minute." }, 429);
    const quota = await consumeAiDailyQuota(env.EMBER_DB, `user:${userId}`, control.aiDailyLimit ?? planSettings.aiDailyLimit);
    if (!quota.allowed) {
      return jsonResponse(
        { error: `Daily AI limit reached (${quota.limit} questions/day). Try again tomorrow.`, dailyLimitReached: true },
        429,
      );
    }
  } else {
    const guestId = request.headers.get("x-ember-guest")?.trim().slice(0, 64) || request.headers.get("cf-connecting-ip") || "guest";
    const quota = await consumeAiDailyQuota(env.EMBER_DB, `guest:${guestId}`, 4);
    if (!quota.allowed || !checkGuestQuota(guestId, 4)) {
      return jsonResponse(
        { error: "You’ve used your 4 free AI questions. Sign in to keep chatting and sync to your PC.", guestLimitReached: true },
        401,
      );
    }
    if (!checkRateLimit(`guest:${guestId}`, 10)) {
      return jsonResponse({ error: "Too many AI requests. Please wait a minute." }, 429);
    }
  }
  if (!hasAnyAiKey(env)) return jsonResponse({ error: "Ember AI is not configured yet." }, 503);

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
    "You are Ember AI, a practical assistant inside the Ember catch & reminders app.",
    "1. Analyze text, code snippets, bugs, ideas, or attached images directly and give concrete ideas, fixes, or next steps — do NOT just ask questions.",
    "2. Have a natural conversation about the selected catch or a new topic.",
    "3. Regulate catches & reminders when asked: set action.kind to 'update_note' or 'create_note', otherwise 'none'.",
    `Reference time: ${nowIso}. Available devices: ${devicesText}.`,
    'Respond ONLY with JSON: {"reply":"...","action":{"kind":"none"|"update_note"|"create_note","title"?:string,"body"?:string,"type"?:"idea"|"bug"|"other","status"?:"active"|"pending"|"completed"|"archived","reminderAt"?:ISO8601,"recurrenceFrequency"?:"daily"|"weekly"|"monthly"|"none","recurrenceInterval"?:number,"deviceId"?:string}}',
    "",
    contextSummary,
  ].join("\n");

  const aiRes = await generateAiJson(env, {
    system: systemText,
    messages: messages.map((m) => ({ role: m.role, text: m.text.slice(0, 4000) })),
    imageDataUrl: note?.photoDataUrl ?? null,
    maxTokens: 1024,
    temperature: 0.6,
  });

  if (!aiRes.ok) {
    return jsonResponse({ error: aiRes.message }, aiRes.status === 429 ? 429 : 503);
  }

  try {
    const parsed = JSON.parse(aiRes.text) as AiChatResult;
    if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
      return jsonResponse({
        reply: parsed.reply.trim(),
        action: parsed.action?.kind ? parsed.action : { kind: "none" },
      });
    }
  } catch {
    /* Fall back to plain-text reply when the model responds conversationally without JSON. */
  }
  const plain = aiRes.text.trim();
  if (plain) {
    return jsonResponse({ reply: plain, action: { kind: "none" } });
  }
  return jsonResponse({ error: "Ember AI returned an unexpected response. Try again." }, 502);
}
