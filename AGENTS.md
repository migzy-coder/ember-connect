<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Ember architecture
- Screens read/write notes only through `notesService` in src/lib/notes-store.ts — swap its implementation for cloud sync without touching UI.
- Platform-specific APIs (storage, audio, pairing, platform detection) live behind interfaces in src/lib/platform/ — one frontend serves PWA, Tauri (Windows) and Capacitor (Android/iOS).
- iPhone support is a manifest-only installable web app (no service worker) — avoids stale caches in previews.
- Brand animations (welcome intro, thinking indicator) live in src/lib/anim/ember-anim.js, browser-only and loaded via dynamic import — keeps SSR safe and the 70KB artwork out of the first load.
- Screen owns edge-back gestures and reads history direction from NavigationMotion; shared navigation stays consistent without per-page gesture logic.
- Capture uses the visual viewport adapter and a flex toolbar inside its visible height; software keyboards cannot cover the editor controls.
- Bottom sheets render in a body portal with focus containment and scroll locking; screen transforms must not reposition modal overlays.
- Local workspace labels and rollout presentation previews live behind platform adapters; they never establish account roles, real pairing or subscription entitlements.
- Catch destinations use explicit device IDs; reminder and photo editors share the existing notes service so remote delivery can be connected without rewriting screens.
- Product pricing and referral constants live in a shared configuration module; views and rule tests consume the same values.
- Annual sharing exports aggregate counts only, never catch text or photo attachments, to preserve privacy.
