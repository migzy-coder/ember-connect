import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv, type Plugin } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

function emberSwPrecache(sentryDsn: string): Plugin {
  return {
    name: "ember-sw-precache",
    apply: "build",
    closeBundle() {
      const assetsRoot = join(process.cwd(), ".cloudflare/output/v1/workers/default/assets");
      const swPath = join(assetsRoot, "sw.js");
      const hashedDir = join(assetsRoot, "assets");
      if (!existsSync(swPath) || !existsSync(hashedDir)) return;

      const files = readdirSync(hashedDir)
        .filter((f) => /\.(js|css)$/i.test(f) && !f.endsWith(".map"))
        .map((f) => `/assets/${f}`);

      let sw = readFileSync(swPath, "utf8");
      sw = sw.replace("__EMBER_CACHE_NAME__", `ember-shell-${version}-${Date.now().toString(36)}`);
      sw = sw.replace("__EMBER_SENTRY_DSN__", sentryDsn);
      sw = sw.replace("/* __EMBER_PRECACHE_ASSETS__ */ []", JSON.stringify(files));
      writeFileSync(swPath, sw, "utf8");
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const sentryDsn = env["VITE_SENTRY_DSN"] ?? process.env["VITE_SENTRY_DSN"] ?? "";
  return {
    define: {
      __EMBER_VERSION__: JSON.stringify(version),
      __EMBER_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    plugins: [
      cloudflare({ viteEnvironment: { name: "ssr" } }),
      tanstackStart({ server: { entry: "server" } }),
      react(),
      tailwindcss(),
      tsconfigPaths(),
      emberSwPrecache(sentryDsn),
    ],
  };
});
