import { createClerkClient, verifyToken } from "@clerk/backend";
import { consumeAiDailyQuota, getAppFlags, getAppPlanSettings, getUserControl } from "./app-config-store";
import type { D1DatabaseLike } from "./db";
import { generateAiJson, hasAnyAiKey, type AiProviderEnv } from "./ai-provider";

type Env = AiProviderEnv & {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  EMBER_DB?: D1DatabaseLike;
};

const reflectionBuckets = new Map<string, { count: number; resetAt: number }>();
const guestReflectionBuckets = new Map<string, { count: number; resetAt: number }>();

function checkReflectionRateLimit(key: string, limit = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  const cur = reflectionBuckets.get(key);
  if (!cur || now > cur.resetAt) {
    reflectionBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

function checkGuestReflectionQuota(key: string, limit = 4, windowMs = 86_400_000): boolean {
  const now = Date.now();
  const cur = guestReflectionBuckets.get(key);
  if (!cur || now > cur.resetAt) {
    guestReflectionBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

async function authorizeReflectionUser(request: Request, env: Env, origin: string): Promise<string | null> {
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

export async function handleAiReflection(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "Request not allowed." }, 403);
  if (!env.CLERK_SECRET_KEY || !env.CLERK_PUBLISHABLE_KEY) return json({ error: "Sign-in is not available right now." }, 503);

  const [flags, planSettings] = await Promise.all([
    getAppFlags(env.EMBER_DB),
    getAppPlanSettings(env.EMBER_DB),
  ]);
  if (!flags.aiEnabled) {
    return json({ error: "Ember AI is currently paused by the administrator." }, 503);
  }

  const uid = await authorizeReflectionUser(request, env, origin);
  if (uid) {
    const control = await getUserControl(env.EMBER_DB, uid);
    if (control.suspended) {
      return json({ error: "Your account is currently suspended. Contact support." }, 403);
    }
    if (!checkReflectionRateLimit(uid)) return json({ error: "Too many reflection requests. Please wait a minute." }, 429);
    const quota = await consumeAiDailyQuota(env.EMBER_DB, `user:${uid}`, control.aiDailyLimit ?? planSettings.aiDailyLimit);
    if (!quota.allowed) {
      return json({ error: `Daily AI limit reached (${quota.limit} questions/day). Try again tomorrow.` }, 429);
    }
  } else {
    const guestId = request.headers.get("x-ember-guest")?.trim().slice(0, 64) || request.headers.get("cf-connecting-ip") || "guest";
    const quota = await consumeAiDailyQuota(env.EMBER_DB, `guest:${guestId}`, 4);
    if (!quota.allowed || !checkGuestReflectionQuota(guestId, 4)) {
      return json({ error: "Free guest limit reached. Sign in to continue reflecting and sync to your PC.", guestLimitReached: true }, 401);
    }
    if (!checkReflectionRateLimit(`guest:${guestId}`, 8)) {
      return json({ error: "Too many reflection requests. Please wait a minute." }, 429);
    }
  }
  if (!hasAnyAiKey(env)) return json({ error: "AI reflections are not configured yet." }, 503);

  let input: { title?: unknown; body?: unknown };
  try {
    input = (await request.json()) as { title?: unknown; body?: unknown };
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 160) : "";
  const body = typeof input.body === "string" ? input.body.trim().slice(0, 2400) : "";
  if (!title && !body) return json({ error: "Add a little detail to this thought first." }, 400);

  const aiRes = await generateAiJson(env, {
    system:
      'You help someone reflect on a personal reminder or thought. Return ONLY valid JSON in this exact format: {"prompts":["...","...","..."]} with 3 brief, specific, practical ideas or reflection prompts.',
    messages: [{ role: "user", text: `Title: ${title}\nThought: ${body}` }],
    maxTokens: 280,
    temperature: 0.6,
  });

  if (!aiRes.ok) {
    return json(
      { error: aiRes.message },
      aiRes.status === 429 ? 429 : 503,
    );
  }

  try {
    const value: unknown = JSON.parse(aiRes.text);
    const arr = Array.isArray(value)
      ? value
      : value && typeof value === "object" && "prompts" in value && Array.isArray((value as { prompts: unknown }).prompts)
        ? (value as { prompts: unknown[] }).prompts
        : [];
    const prompts = arr
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (prompts.length) return json({ prompts });
  } catch {
    /* Fall back to line-split prompts if the model returned plain bullet points. */
  }
  const fallbackPrompts = aiRes.text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 3);
  if (fallbackPrompts.length) return json({ prompts: fallbackPrompts });
  return json({ error: "Ember couldn’t format that reflection. Please try again." }, 502);
}
