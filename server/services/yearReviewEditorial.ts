import { TEXT_MODEL } from "../../shared/aiModels";
import { editorialTones, isEditorialTone, type EditorialTone } from "../../shared/yearReviewNarrative";

export function createReviewEditor({
  getKey = () => process.env.OPENAI_API_KEY,
  request = globalThis.fetch,
  now = Date.now,
}: { getKey?: () => string | undefined; request?: typeof fetch; now?: () => number } = {}) {
  let cached: { until: number; tone: EditorialTone } | undefined;
  let inFlight: Promise<EditorialTone> | undefined;
  const fallback = "reflective";
  return function selectTone(): Promise<EditorialTone> {
    if (cached && cached.until > now()) return Promise.resolve(cached.tone);
    if (inFlight) return inFlight;
    const apiKey = getKey();
    if (!apiKey) return Promise.resolve(fallback);
    // A shared editorial decision. This request never includes runner or account data.
    inFlight = (async () => {
      let tone: EditorialTone = fallback, ttl = 15 * 60_000;
      try {
        const result = await request("https://api.openai.com/v1/responses", {
          method: "POST",
          signal: AbortSignal.timeout(2_200),
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: TEXT_MODEL, store: false, reasoning: { effort: "none" }, max_output_tokens: 96,
            instructions: "Act as an editor for a free annual running recap. Pick one tone for the closing line for a varied audience of runners, from beginners to experienced. Quiet: remember a run fondly. Forward: ask which run makes them want to head out again. Reflective: distance alone doesn't say which run mattered. Prefer a direct, memorable reflection with no implied achievement.",
            input: "Choose the strongest tone for the final frame of the running recap.",
            text: { format: { type: "json_schema", name: "recap_editorial_tone", strict: true,
              schema: { type: "object", properties: { tone: { type: "string", enum: editorialTones } },
                required: ["tone"], additionalProperties: false } } },
          }),
        });
        if (result.ok) {
          const data = await result.json() as { status?: string; output?: { content?: { type?: string; text?: string }[] }[] };
          const value = data.output?.flatMap(item => item.content ?? []).find(item => item.type === "output_text")?.text;
          if (data.status === "completed" && value && value.length < 150) {
            const selected: unknown = JSON.parse(value)?.tone;
            if (isEditorialTone(selected)) { tone = selected; ttl = 24 * 60 * 60_000; }
          }
        }
      } catch { /* The recap never depends on model access. */ }
      cached = { tone, until: now() + ttl };
      return tone;
    })().finally(() => { inFlight = undefined; });
    return inFlight;
  };
}

export const selectYearReviewTone = createReviewEditor();
