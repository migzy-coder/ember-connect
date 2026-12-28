const CACHE = "__EMBER_CACHE_NAME__";
const PRECACHE_ASSETS = /* __EMBER_PRECACHE_ASSETS__ */ [];
const SHELL = [
  "/home",
  "/notes",
  "/capture",
  "/voice",
  "/ai",
  "/profile",
  "/auth",
  "/download",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/animations/404.json",
  "/animations/loading.json",
  ...PRECACHE_ASSETS,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.allSettled(
          SHELL.map(async (url) => {
            const res = await fetch(new Request(url, { cache: "reload" }));
            if (res.ok && !res.redirected) await cache.put(url, res);
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("ember-shell-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let payload = { title: "Ember reminder", body: "Your reminder is due.", noteId: "", tag: "ember-reminder" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    if (event.data) payload.body = event.data.text() || payload.body;
  }

  event.waitUntil((async () => {
    await self.registration.showNotification(payload.title || "Ember reminder", {
      body: payload.body || "Your reminder is due.",
      tag: payload.tag || (payload.noteId ? `ember-${payload.noteId}` : "ember-reminder"),
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { noteId: payload.noteId || "" },
    });
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: "ember:sync" });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const noteId = event.notification.data?.noteId;
  const destination = noteId ? `/notes/${encodeURIComponent(noteId)}` : "/home";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) {
        await existing.navigate(destination);
        await existing.focus();
        return;
      }
      await self.clients.openWindow(destination);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected) {
            void caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
          }
          return response;
        })
        .catch(async () => {
          if (url.pathname === "/") {
            const home = await caches.match("/home");
            if (home) return home;
          }
          return (
            (await caches.match(request, { ignoreSearch: true })) ||
            (await caches.match("/home")) ||
            Response.error()
          );
        }),
    );
    return;
  }

  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/animations/") ||
    /\.(js|css|png|jpg|svg|webp|woff2?|json|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response.ok) void caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
              return response;
            })
            .catch(() => Response.error()),
      ),
    );
  }
});
