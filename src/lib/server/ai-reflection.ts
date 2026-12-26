import { createClerkClient, verifyToken } from "@clerk/backend";

type Env = {
  CLERK_SECRET_KEY?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
};

const reflectionBuckets = new Map<string, { count: number; resetAt: number }>();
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

  const uid = await authorizeReflectionUser(request, env, origin);
  if (!uid) return json({ error: "Please sign in to use reflections." }, 401);
  if (!checkReflectionRateLimit(uid)) return json({ error: "Too many reflection requests. Please wait a minute." }, 429);
  if (!env.GEMINI_API_KEY) return json({ error: "AI reflections are not configured yet." }, 503);

  let input: { title?: unknown; body?: unknown };
  try {
    input = (await request.json()) as { title?: unknown; body?: unknown };
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 160) : "";
  const body = typeof input.body === "string" ? input.body.trim().slice(0, 2400) : "";
  if (!title && !body) return json({ error: "Add a little detail to this thought first." }, 400);

  const models = [...new Set([env.GEMINI_MODEL, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter((m): m is string => Boolean(m)))];
  let upstream: Response | null = null;
  for (const model of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "You help someone reflect on a personal reminder or thought. Return exactly 3 brief, kind, specific, open-ended reflection questions. Do not answer the thought, give advice, or add markdown." }],
          },
          contents: [{ role: "user", parts: [{ text: `Title: ${title}\nThought: ${body}` }] }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 220,
            responseMimeType: "application/json",
            responseSchema: { type: "ARRAY", items: { type: "STRING" } },
          },
        }),
      });
      upstream = res;
      if (res.ok || (res.status !== 404 && res.status !== 400)) break;
    } catch (error) {
      console.error("Gemini request failed for", model, error);
    }
  }

  if (!upstream) {
    return json({ error: "Ember couldn’t reach the reflection service. Try again shortly." }, 503);
  }
  if (!upstream.ok) {
    console.error("Gemini returned status", upstream.status);
    return json(
      { error: upstream.status === 429 ? "The free AI limit has been reached for now. Try again later." : `AI service returned ${upstream.status}. Check your Gemini API key.` },
      upstream.status === 429 ? 429 : 503,
    );
  }

  try {
    const result = (await upstream.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = result.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) throw new Error("Expected question list");
    const prompts = value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean).slice(0, 3);
    if (!prompts.length) throw new Error("Empty question list");
    return json({ prompts });
  } catch (error) {
    console.error("Could not parse Gemini reflection response", error);
    return json({ error: "Ember couldn’t format that reflection. Please try again." }, 502);
  }
}
