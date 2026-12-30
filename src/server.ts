import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { handleClerkWebhook } from "./lib/server/clerk-webhook";
import { handleAiChat } from "./lib/server/ai-chat";
import { handleAiReflection } from "./lib/server/ai-reflection";
import { handleDevices } from "./lib/server/devices";
import { handleFeedbackSubmit, handlePublicConfig } from "./lib/server/feedback";
import { handleKingApi } from "./lib/server/king";
import { logServerError } from "./lib/server/app-config-store";
import { handlePush } from "./lib/server/push";
import { runDueReminderPush } from "./lib/server/reminder-cron";
import { handleSync } from "./lib/server/sync";
import { EmberSyncHub } from "./lib/server/sync-hub";
import { verifyBearerUser, type ServerEnv } from "./lib/server/db";

export { EmberSyncHub };

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function preventHtmlCaching(response: Response): Response {
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-cache");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function resolveLatestWindowsVersion(): Promise<string | null> {
  try {
    const res = await fetch("https://github.com/migzy-coder/ember-connect/releases/latest/download/latest.json", {
      headers: { "user-agent": "ember-connect" },
    });
    if (res.ok) {
      const data = (await res.json()) as { version?: unknown };
      if (typeof data.version === "string" && /^\d+\.\d+\.\d+/.test(data.version)) {
        return data.version;
      }
    }
  } catch (error) {
    console.warn("Could not resolve latest.json version", error);
  }
  return null;
}

async function handleWindowsDownload(): Promise<Response> {
  const version = (await resolveLatestWindowsVersion()) ?? "1.0.11";
  const filename = `Ember_${version}_x64-setup.exe`;
  const exeUrl = `https://github.com/migzy-coder/ember-connect/releases/download/desktop-v${version}/${filename}`;

  try {
    const upstream = await fetch(exeUrl, {
      headers: { "user-agent": "ember-connect" },
      redirect: "follow",
    });
    if (upstream.ok && upstream.body) {
      const headers = new Headers();
      headers.set("Content-Type", "application/octet-stream");
      headers.set("Content-Disposition", `attachment; filename="${filename}"`);
      headers.set("Cache-Control", "public, max-age=300");
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) headers.set("Content-Length", contentLength);
      return new Response(upstream.body, { status: 200, headers });
    }
  } catch (error) {
    console.warn("Could not stream Windows installer", error);
  }

  return new Response("The Windows installer is temporarily unavailable. Please try again in a moment.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (url.pathname === "/api/download/windows") return await handleWindowsDownload();
      if (url.pathname.startsWith("/api/king/")) return await handleKingApi(request, env as ServerEnv, url.pathname);
      if (url.pathname === "/api/config") return await handlePublicConfig(request, env as ServerEnv);
      if (url.pathname === "/api/feedback") return await handleFeedbackSubmit(request, env as ServerEnv);
      if (url.pathname === "/api/webhooks/clerk") return await handleClerkWebhook(request, env as Parameters<typeof handleClerkWebhook>[1]);
      if (url.pathname === "/api/ai/chat") return await handleAiChat(request, env as Parameters<typeof handleAiChat>[1]);
      if (url.pathname === "/api/ai/reflection") return await handleAiReflection(request, env as Parameters<typeof handleAiReflection>[1]);
      if (url.pathname === "/api/sync") return await handleSync(request, env as ServerEnv);
      if (url.pathname === "/api/sync/ws") {
        const serverEnv = env as ServerEnv;
        if (!serverEnv.SYNC_HUB) return new Response("WebSocket sync unavailable", { status: 503 });
        const auth = await verifyBearerUser(request, serverEnv);
        if ("error" in auth) return auth.error;
        const stub = serverEnv.SYNC_HUB.get(serverEnv.SYNC_HUB.idFromName(auth.userId));
        return await stub.fetch(request);
      }
      if (url.pathname === "/api/devices") return await handleDevices(request, env as ServerEnv);
      if (url.pathname.startsWith("/api/push/")) return await handlePush(request, env as ServerEnv, url.pathname);
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return preventHtmlCaching(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      const serverEnv = env as ServerEnv;
      const waitCtx = ctx as { waitUntil?: (p: Promise<unknown>) => void } | undefined;
      if (serverEnv?.EMBER_DB) {
        const p = logServerError(serverEnv.EMBER_DB, new URL(request.url).pathname, error);
        if (waitCtx?.waitUntil) waitCtx.waitUntil(p);
      }
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
  scheduled(_controller: unknown, env: ServerEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(runDueReminderPush(env));
  },
};
