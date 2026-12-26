let cachedWorkingModel: string | null = null;

async function discoverGeminiModel(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const usable = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && m.name)
      .map((m) => m.name!.replace(/^models\//, ""));
    const flash = usable.filter((n) => n.includes("flash"));
    const other = usable.filter((n) => !n.includes("flash"));
    return [...flash, ...other].slice(0, 4);
  } catch {
    return [];
  }
}

export async function callGeminiGenerateContent(
  apiKey: string,
  preferredModel: string | undefined,
  body: unknown,
  timeoutMs = 25_000,
): Promise<Response | null> {
  const candidates = [
    ...new Set(
      [
        cachedWorkingModel,
        preferredModel,
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
        "gemini-flash-latest",
      ].filter((m): m is string => Boolean(m)),
    ),
  ];

  const tryModels = async (models: string[]): Promise<Response | null> => {
    let lastRes: Response | null = null;
    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify(body),
          },
        );
        lastRes = res;
        if (res.ok) {
          cachedWorkingModel = model;
          return res;
        }
        if (res.status !== 404 && res.status !== 400) return res;
      } catch (error) {
        console.error("Gemini request failed for", model, error);
      }
    }
    return lastRes;
  };

  let res = await tryModels(candidates);
  if (!res || res.status === 404) {
    const discovered = (await discoverGeminiModel(apiKey)).filter((m) => !candidates.includes(m));
    if (discovered.length) {
      res = await tryModels(discovered);
    }
  }
  return res;
}
