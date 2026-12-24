# Ember for Windows

Ember Desktop is a Windows app built with Tauri. It opens the hosted PWA at `https://ember.miguelyango.com`, so web releases appear in the desktop app without rebuilding the Windows installer. The desktop app also checks GitHub Releases for signed desktop updates on launch and asks the user before installing one.

## Build locally

Install the Windows prerequisites for Tauri (Microsoft C++ Build Tools and WebView2), then run:

```powershell
bun install --frozen-lockfile
bun run desktop:dev
bun run desktop:build
```

The Windows NSIS installer is written under `src-tauri/target/release/bundle/nsis/`.

## Publish a desktop release

The GitHub Actions workflow `.github/workflows/desktop-release.yml` builds a Windows installer and publishes the installer, its update signature, and `latest.json` when a `desktop-v*` tag is pushed.

Before the first release, add the contents of the locally generated `src-tauri/keys/ember-updater.key` file as the repository Actions secret named `TAURI_SIGNING_PRIVATE_KEY`. The private key file is intentionally ignored by Git. Keep a secure backup: future installers must be signed with the same key or existing installs will reject them. Never commit or paste the private key into source files. The public key is embedded in `src-tauri/tauri.conf.json` and is safe to publish.

For each desktop release, update `version` in both `package.json` (optional for app code) and `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml` to the same new version, commit and push, then create and push a matching tag, for example:

```powershell
git tag desktop-v1.0.1
git push origin desktop-v1.0.1
```

GitHub Actions creates the public GitHub Release used for both downloads and updater checks. Users can download the `.exe` installer from that release. Keep the GitHub repository public if anonymous downloads are expected; the in-app updater endpoint uses the public latest release.

The updater signature verifies Ember's update package. It is not an Authenticode publisher certificate, so Windows may show an unknown-publisher or SmartScreen prompt until the installer is signed with a Windows code-signing certificate.

## Data and access

The desktop wrapper and PWA use the same Ember website, but browser storage is isolated per app. Local-only reminder data or attachments are not automatically synchronized between a browser-installed PWA and the Windows desktop app. Cloud sync and Clerk-backed account storage must be implemented before treating reminders as cross-device data. The Tauri remote capability grants only the hosted Ember origin access to updater and relaunch commands; the website does not receive filesystem access.
