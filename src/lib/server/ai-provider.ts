export interface AiProviderEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  MISTRAL_API_KEY?: string;
  MISTRAL_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

export interface AiTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AiCallOptions {
  system: string;
  messages: AiTurn[];
  imageDataUrl?: string | null;
  maxTokens?: number;
  temperature?: number;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1]!.trim() : trimmed;
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  opts: AiCallOptions,
  extraHeaders: Record<string, string> = {},
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const formattedMessages = [
    { role: "system", content: opts.system },
    ...opts.messages.map((m, idx) => {
      if (idx === 0 && m.role === "user" && opts.imageDataUrl) {
        return {
          role: "user",
          content: [
            { type: "text", text: m.text },
            { type: "image_url", image_url: { url: opts.imageDataUrl } },
          ],
        };
      }
      return { role: m.role, content: m.text };
    }),
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      temperature: opts.temperature ?? 0.6,
      max_tokens: opts.maxTokens ?? 900,
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status, message: `AI returned ${res.status}` };
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) return { ok: false, status: 502, message: "Empty AI response" };
  return { ok: true, text: stripJsonFences(content) };
}

function parseDataImage(dataUrl?: string | null): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match || match[2]!.length > 3_500_000) return null;
  return { mimeType: match[1]!, data: match[2]! };
}

async function callGemini(
  apiKey: string,
  preferredModel: string | undefined,
  opts: AiCallOptions,
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  const model = preferredModel || "gemini-2.5-flash";
  const img = parseDataImage(opts.imageDataUrl);
  const contents = opts.messages.map((m, idx) => {
    const parts: Array<Record<string, unknown>> = [{ text: m.text }];
    if (idx === 0 && m.role === "user" && img) {
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents,
        generationConfig: {
          temperature: opts.temperature ?? 0.6,
          maxOutputTokens: opts.maxTokens ?? 900,
          responseMimeType: "application/json",
        },
      }),
    },
  );
  if (!res.ok) return { ok: false, status: res.status, message: `Gemini returned ${res.status}` };
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) return { ok: false, status: 502, message: "Empty Gemini response" };
  return { ok: true, text: stripJsonFences(text) };
}

export function hasAnyAiKey(env: AiProviderEnv): boolean {
  return Boolean(env.MISTRAL_API_KEY || env.GROQ_API_KEY || env.OPENROUTER_API_KEY || env.GEMINI_API_KEY);
}

export async function generateAiJson(
  env: AiProviderEnv,
  opts: AiCallOptions,
): Promise<{ ok: true; text: string } | { ok: false; status: number; message: string }> {
  let lastError: { ok: false; status: number; message: string } = {
    ok: false,
    status: 503,
    message: "No AI provider configured.",
  };

  if (env.MISTRAL_API_KEY) {
    const model = opts.imageDataUrl
      ? "pixtral-12b-latest"
      : env.MISTRAL_MODEL || "mistral-small-latest";
    try {
      const res = await callOpenAiCompatible("https://api.mistral.ai/v1/chat/completions", env.MISTRAL_API_KEY, model, opts);
      if (res.ok) return res;
      lastError = res;
    } catch {
      lastError = { ok: false, status: 503, message: "Mistral timed out." };
    }
  }

  if (env.GROQ_API_KEY) {
    const model = env.GROQ_MODEL || "llama-3.3-70b-versatile";
    try {
      const res = await callOpenAiCompatible(
        "https://api.groq.com/openai/v1/chat/completions",
        env.GROQ_API_KEY,
        model,
        { ...opts, imageDataUrl: null },
      );
      if (res.ok) return res;
      lastError = res;
    } catch {
      lastError = { ok: false, status: 503, message: "Groq timed out." };
    }
  }

  if (env.OPENROUTER_API_KEY) {
    const model = env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free";
    try {
      const res = await callOpenAiCompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        env.OPENROUTER_API_KEY,
        model,
        opts,
        { "HTTP-Referer": "https://ember.miguelyango.com", "X-Title": "Ember" },
      );
      if (res.ok) return res;
      lastError = res;
    } catch {
      lastError = { ok: false, status: 503, message: "OpenRouter timed out." };
    }
  }

  if (env.GEMINI_API_KEY) {
    try {
      const res = await callGemini(env.GEMINI_API_KEY, env.GEMINI_MODEL, opts);
      if (res.ok) return res;
      lastError = res;
    } catch {
      lastError = { ok: false, status: 503, message: "Gemini timed out." };
    }
  }

  return lastError;
}
