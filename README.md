# Ember Connect

go on build ember for the logo for the moment go with the design we will do the desktop part after , just do the frontend , i will connect my app to the pc app , my pc app  will be surely in .exe and my mobile surely apk, but i want it to be in a way i can give iphone users to use and they can connect with thier pc

# Ember

Ember is an installable web app for capturing ideas and bugs on the go. The same frontend is structured for web/PWA, desktop, and mobile packaging.

## Development

This project uses Bun.

```sh
bun install
bun run dev
```

## Cloudflare Workers

Build and deploy the TanStack Start app to Cloudflare Workers:

```sh
bun run build
cf deploy
```

Production: [ember.miguelyango.com](https://ember.miguelyango.com).

## PWA

The root route includes the web app manifest, install metadata, and Apple touch icon for Safari's Add to Home Screen flow. Notes currently stay on the device; cloud sync is not configured.

## Windows desktop app

The Tauri desktop wrapper opens the hosted Ember app and checks for signed desktop updates on launch. See [the Windows desktop release guide](docs/desktop-app.md) for local build and GitHub Release setup.
