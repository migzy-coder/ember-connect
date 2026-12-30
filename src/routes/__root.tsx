import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  useLocation,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { ClerkProvider, useAuth } from "@clerk/tanstack-react-start";
import { TabBar, TAB_PATHS } from "@/components/ember/TabBar";
import { WelcomeIntro } from "@/components/ember/WelcomeIntro";
import { NavigationMotion } from "@/components/ember/NavigationMotion";
import { StateAnimation } from "@/components/ember/StateAnimation";
import { captureSentryException } from "@/lib/sentry";
import { applyTheme, getThemePref, themeBootScript } from "@/lib/theme";

import appCss from "../styles.css?url";
import { playAttentionChime, pushNotchUpdate, startReminderRuntime } from "@/lib/reminder-runtime";
import { clearGuestNotes, getGuestNotesCount, mergeSyncedNotes, migrateGuestNotesToCurrentScope, notesService, purgeExpiredReadNotes, setNotesAccountScope } from "@/lib/notes-store";
import { createHttpSyncProvider, getSyncCursor, setSyncAccountScope, setSyncCursor, syncQueue, useSyncError } from "@/lib/sync-queue";
import { getLocalDevice, setDevicePlace, syncDevices, useDevicePlace, workspaceService, type DevicePlace } from "@/lib/platform/workspace";
import { ensurePushSubscription, setPushContext } from "@/lib/push-client";
import { checkForNativeDesktopUpdate } from "@/lib/app-updater";
import { syncAppConfig, useAppConfig } from "@/lib/app-config";
import { LocaleProvider } from "@/lib/locale";
import { Bell, CheckCheck, FileText, Folder, LayoutDashboard, Plus, Settings, Sparkles } from "lucide-react";


function NotFoundComponent() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-6">
      <div className="max-w-sm text-center">
        <StateAnimation kind="not-found" className="mx-auto h-52 w-full" />
        <h1 className="mt-2 text-xl font-semibold text-foreground">We couldn’t find that page</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have moved. Your catches are still safe.</p>
        <div className="mt-5">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  captureSentryException(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <StateAnimation kind="not-found" className="mx-auto mb-3 h-48 w-full max-w-sm" />
        <h1 className="text-xl font-semibold tracking-tight text-foreground">This page didn’t load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Ember — Your thoughts, never lost" },
      { name: "description", content: "Capture ideas and bugs on your phone, pick them up on your PC." },
      { name: "author", content: "Ember" },
      { name: "theme-color", content: "#232B2A" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Ember" },
      { property: "og:title", content: "Ember — Your thoughts, never lost" },
      { property: "og:description", content: "Capture ideas and bugs on your phone, pick them up on your PC." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { pathname } = useLocation();
  const router = useRouter();
  const [hostFlags, setHostFlags] = useState({ kingHost: false, desktopHost: false, isTauri: false });
  useEffect(() => {
    const host = window.location.hostname;
    const isTauri = "__TAURI_INTERNALS__" in window;
    const kingHost = host === "king.ember.miguelyango.com";
    const desktopHost = host === "desktop.ember.miguelyango.com";
    setHostFlags({ kingHost, desktopHost, isTauri });
    if (kingHost && pathname !== "/king") {
      void router.navigate({ to: "/king", replace: true });
      return;
    }
    if (!desktopHost) return;
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.matchMedia("(max-width: 720px)").matches;
    if (mobile && !isTauri) window.location.replace(`https://ember.miguelyango.com${window.location.pathname}${window.location.search}${window.location.hash}`);
  }, [pathname, router]);
  const isKingRoute = hostFlags.kingHost || pathname === "/king" || pathname.startsWith("/king/");
  const isDesktop = !isKingRoute && (hostFlags.isTauri || hostFlags.desktopHost);
  useEffect(() => {
    applyTheme(getThemePref());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => applyTheme(getThemePref());
    media.addEventListener("change", change);
    const stopRuntime = startReminderRuntime();
    let serviceWorkerInterval: number | undefined;
    let serviceWorkerRegistration: ServiceWorkerRegistration | undefined;
    const checkServiceWorkerUpdate = () => { if (document.visibilityState === "visible") void serviceWorkerRegistration?.update().catch((error: unknown) => console.warn("Ember service worker update check failed", error)); };
    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
        serviceWorkerRegistration = registration;
        return registration.update();
      }).catch((error: unknown) => console.warn("Ember offline shell registration failed", error));
      document.addEventListener("visibilitychange", checkServiceWorkerUpdate);
      serviceWorkerInterval = window.setInterval(checkServiceWorkerUpdate, 30 * 60 * 1000);
    }
    // The same hosted PWA runs inside the Windows desktop shell. Only the Tauri
    // build exposes this bridge; normal browser/PWA visits do not load the updater.
    if ("__TAURI_INTERNALS__" in window) {
      const runDesktopUpdateCheck = () => {
        void checkForNativeDesktopUpdate(true).catch((error) => {
          console.warn("Ember desktop update check failed", error);
        });
      };
      const timer = window.setTimeout(runDesktopUpdateCheck, 2500);
      const tauriUpdateInterval = window.setInterval(runDesktopUpdateCheck, 6 * 60 * 60 * 1000);
      return () => {
        window.clearTimeout(timer);
        window.clearInterval(tauriUpdateInterval);
        if (serviceWorkerInterval !== undefined) window.clearInterval(serviceWorkerInterval);
        document.removeEventListener("visibilitychange", checkServiceWorkerUpdate);
        media.removeEventListener("change", change);
        stopRuntime();
      };
    }
    return () => { if (serviceWorkerInterval !== undefined) window.clearInterval(serviceWorkerInterval); document.removeEventListener("visibilitychange", checkServiceWorkerUpdate); media.removeEventListener("change", change); stopRuntime(); };
  }, []);

  const app = (
    <LocaleProvider>
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <MotionConfig reducedMotion="user">
        <Toaster position="top-center" />
        {!isKingRoute && <WelcomeIntro />}
        {isKingRoute ? (
          <Outlet />
        ) : isDesktop ? <div className="desktop-workspace">
          <aside className="desktop-sidebar">
            <Link to="/home" className="desktop-brand">Ember</Link>
            <p className="desktop-nav-label">WORKSPACE</p>
            <nav aria-label="Workspace" className="desktop-nav">
              <Link to="/home" className={pathname === "/home" ? "active" : ""}><LayoutDashboard />Dashboard</Link>
              <Link to="/notes" className={pathname.startsWith("/notes") ? "active" : ""}><FileText />My Notes</Link>
              <Link to="/read" className={pathname === "/read" ? "active" : ""}><CheckCheck />Read Catches</Link>
              <Link to="/notes" search={{ type: "idea" }}><Folder />Categories</Link>
              <Link to="/notes" search={{ status: "active" }}><Bell />Reminders</Link>
              <Link to="/ai" className={pathname === "/ai" ? "active" : ""}><Sparkles />Ember AI</Link>
              <Link to="/profile" className={pathname === "/profile" ? "active" : ""}><Settings />Settings</Link>
            </nav>
            <div className="desktop-sidebar-bottom"><Link to="/auth" className="desktop-account-link">Sign in / Connect devices</Link><small>Use the same Ember account on your phone and PC.</small></div>
          </aside>
          <section className="desktop-main">
            <header className="desktop-topbar"><span>Workspace <span aria-hidden="true">›</span> {pathname === "/home" ? "Dashboard" : pathname.includes("notes") ? "My Notes" : pathname.slice(1)}</span><Link to="/capture" className="desktop-new"><Plus />New note</Link></header>
            <NavigationMotion><Outlet /></NavigationMotion>
          </section>
        </div> : <><NavigationMotion><Outlet /></NavigationMotion>{TAB_PATHS.includes(pathname) && <TabBar />}</>}
      </MotionConfig>
    </QueryClientProvider>
    </LocaleProvider>
  );
  const publishableKey = import.meta.env["VITE_CLERK_PUBLISHABLE_KEY"];
  return publishableKey ? <ClerkProvider publishableKey={publishableKey}><NotesAccountScope>{app}</NotesAccountScope></ClerkProvider> : app;
}

function NotesAccountScope({ children }: { children: ReactNode }) {
  const { isLoaded, userId, getToken } = useAuth();
  const [guestCount, setGuestCount] = useState(0);
  const syncError = useSyncError();
  const appConfig = useAppConfig();
  const [dismissedAnnId, setDismissedAnnId] = useState<string>("");
  const devicePlace = useDevicePlace();
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    setIsDesktop("__TAURI_INTERNALS__" in window || window.location.hostname === "desktop.ember.miguelyango.com");
  }, []);
  const askDevicePlace = Boolean(isDesktop && isLoaded && userId && devicePlace === null);
  const activeAnnouncement = appConfig.announcement?.enabled && appConfig.announcement.id !== dismissedAnnId ? appConfig.announcement : null;

  useEffect(() => {
    if (isLoaded) return;
    try {
      const cachedScope = localStorage.getItem("ember.last-user-id.v1");
      if (cachedScope) {
        setNotesAccountScope(cachedScope);
        setSyncAccountScope(cachedScope);
      }
    } catch { /* ignore */ }
  }, [isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      if (userId) localStorage.setItem("ember.last-user-id.v1", userId);
      else localStorage.removeItem("ember.last-user-id.v1");
    } catch { /* ignore */ }
    setNotesAccountScope(userId ?? null);
    setSyncAccountScope(userId ?? null);
    if (userId) {
      setGuestCount(getGuestNotesCount());
      const localDevice = getLocalDevice();
      setPushContext(getToken, localDevice.id);
      const provider = createHttpSyncProvider(getToken);
      syncQueue.setTransport(provider);
      let disposed = false;
      let ws: WebSocket | null = null;
      let wsReconnectTimer: number | undefined;

      const synchronize = async () => {
        if (disposed || (typeof navigator !== "undefined" && !navigator.onLine)) return;
        try {
          await syncQueue.flush();
          const savedCursor = getSyncCursor();
          const prevIds = new Set(notesService.list().map((n) => n.id));
          const result = await provider.pull(savedCursor);
          if (disposed) return;
          mergeSyncedNotes(result.changes, result.deletedIds ?? []);
          if (savedCursor && result.changes.length) {
            const incoming = result.changes.filter((n) => !prevIds.has(n.id));
            if (incoming.length) {
              pushNotchUpdate(`New from phone: ${incoming[0]!.title || "Catch"}`, false, incoming[0]!.id);
              playAttentionChime();
            }
          }
          if (!savedCursor && !result.changes.length) {
            for (const note of notesService.list()) syncQueue.enqueueUpsert(note);
            await syncQueue.flush();
          }
          if (result.cursor) setSyncCursor(result.cursor);
        } catch (error) {
          console.warn("Ember catch sync deferred", error);
        }
      };

      const connectWs = async () => {
        if (disposed || (typeof navigator !== "undefined" && !navigator.onLine)) return;
        try {
          const token = await getToken();
          if (!token || disposed) return;
          const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
          ws = new WebSocket(`${proto}//${window.location.host}/api/sync/ws?token=${encodeURIComponent(token)}`);
          ws.onmessage = (event) => {
            if (typeof event.data === "string" && event.data.includes('"sync"')) {
              void synchronize();
            }
          };
          ws.onclose = () => {
            ws = null;
            if (!disposed) {
              wsReconnectTimer = window.setTimeout(() => void connectWs(), 15_000);
            }
          };
        } catch {
          /* Polling fallback handles sync when WebSocket is unavailable. */
        }
      };

      void syncDevices(getToken);
      void syncAppConfig(getToken);
      void ensurePushSubscription(getToken, localDevice.id);
      purgeExpiredReadNotes();
      void synchronize();
      void connectWs();

      const interval = window.setInterval(() => {
        if (document.visibilityState === "visible") void synchronize();
      }, 15_000);
      const backgroundInterval = window.setInterval(() => {
        if (document.visibilityState !== "visible") void synchronize();
      }, 30_000);
      const onResume = () => {
        if (document.visibilityState === "visible") {
          void synchronize();
          void syncDevices(getToken);
          if (!ws) void connectWs();
        }
      };
      const onSwMessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === "ember:sync") void synchronize();
      };
      window.addEventListener("online", synchronize);
      window.addEventListener("focus", onResume);
      document.addEventListener("visibilitychange", onResume);
      if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", onSwMessage);
      return () => {
        disposed = true;
        if (wsReconnectTimer) window.clearTimeout(wsReconnectTimer);
        ws?.close();
        window.clearInterval(interval);
        window.clearInterval(backgroundInterval);
        window.removeEventListener("online", synchronize);
        window.removeEventListener("focus", onResume);
        document.removeEventListener("visibilitychange", onResume);
        if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", onSwMessage);
      };
    } else {
      setGuestCount(0);
      setPushContext(null, null);
      syncQueue.setTransport(null);
      workspaceService.clearSyncedDevices();
      void syncAppConfig(null);
    }
    return undefined;
  }, [isLoaded, userId, getToken]);
  return (
    <>
      {activeAnnouncement && (
        <div
          role="status"
          className={`fixed inset-x-0 top-2 z-50 mx-auto flex max-w-md items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg ${
            activeAnnouncement.tone === "warning"
              ? "border-bug/40 bg-card text-foreground"
              : "border-sage/40 bg-card text-foreground"
          }`}
        >
          <div className="min-w-0 flex-1">
            {activeAnnouncement.title && <p className="font-semibold">{activeAnnouncement.title}</p>}
            {activeAnnouncement.body && <p className="mt-0.5 text-muted-foreground">{activeAnnouncement.body}</p>}
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnId(activeAnnouncement.id)}
            className="shrink-0 rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground"
          >
            Dismiss
          </button>
        </div>
      )}
      {askDevicePlace && (
        <div role="dialog" aria-label="Choose this PC's place" className="fixed inset-x-0 top-3 z-50 mx-auto max-w-md rounded-2xl border border-border bg-card p-4 shadow-xl">
          <p className="text-sm font-semibold text-foreground">Where is this PC?</p>
          <p className="mt-1 text-xs text-muted-foreground">Choose a place so reminders set for Home, Work, or Other only ring on the right computer.</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(["home", "work", "other"] as DevicePlace[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setDevicePlace(p)}
                className="min-h-10 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold capitalize text-foreground hover:bg-accent"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}
      {guestCount > 0 && (
        <div role="status" className="fixed inset-x-0 top-2 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-lg">
          <span className="min-w-0 flex-1">Move {guestCount} local note{guestCount > 1 ? "s" : ""} into your account?</span>
          <button
            type="button"
            onClick={() => {
              migrateGuestNotesToCurrentScope();
              setGuestCount(0);
              void syncQueue.flush().catch(() => {});
            }}
            className="rounded-lg bg-primary px-2.5 py-1 font-semibold text-primary-foreground"
          >
            Move
          </button>
          <button
            type="button"
            onClick={() => {
              clearGuestNotes();
              setGuestCount(0);
            }}
            className="rounded-lg border border-border px-2 py-1 text-muted-foreground"
          >
            Keep separate
          </button>
        </div>
      )}
      {syncError && (
        <div role="alert" className="fixed inset-x-0 bottom-20 z-50 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-bug/40 bg-card px-3 py-2 text-xs text-bug shadow-lg">
          <span className="min-w-0 flex-1">{syncError}</span>
          <button type="button" onClick={() => syncQueue.clearError()} className="underline">
            Dismiss
          </button>
        </div>
      )}
      {children}
    </>
  );
}
