# Enable Ember reflections with Gemini

Ember calls Gemini only when a signed-in user opens a reminder and chooses **Create reflection**. The title and reminder text are sent to Google; the API key stays in the Cloudflare Worker.

1. In [Google AI Studio](https://aistudio.google.com/app/apikey), create an API key for a project that has Gemini API free-tier access.
2. In Cloudflare, open **Workers & Pages → ember-connect → Settings → Variables and Secrets**.
3. Add `GEMINI_API_KEY` as a **Secret**, then save and deploy a new Worker version.
4. Keep the Worker on the free Google tier unless you deliberately choose to enable billing. Free-tier access and quotas depend on the Google project and can change. Google says free-tier content may be used to improve its products, so Ember asks the user before sending reminder text.

Ember defaults to `gemini-3.5-flash-lite`. To select another supported model, add `GEMINI_MODEL` as a regular Worker variable. A missing key leaves reminders working and shows a setup message when someone requests a reflection.
