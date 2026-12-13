/// <reference lib="webworker" />
// Custom service worker: precache the app shell + library texts, cache
// YouTube thumbnails, and show the daily Stoic reminder push.
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from "workbox-precaching";
import { registerRoute, NavigationRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { clientsClaim } from "workbox-core";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const scope = new URL(self.registration.scope);
registerRoute(new NavigationRoute(createHandlerBoundToURL(new URL("index.html", scope).pathname)));

registerRoute(
  ({ url }) => url.pathname.includes("/library/") && url.pathname.endsWith(".json"),
  new CacheFirst({ cacheName: "library-texts" }),
);
registerRoute(
  ({ url }) => url.hostname === "i.ytimg.com",
  new CacheFirst({
    cacheName: "yt-thumbs",
    plugins: [new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
);

interface PushPayload { title?: string; body?: string; url?: string; tag?: string }

self.addEventListener("push", (event) => {
  let data: PushPayload = {};
  try { data = event.data?.json() ?? {}; } catch { data = { body: event.data?.text() }; }
  const title = data.title || "Stoic's Toolkit";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Your day is ready. What is within your control today?",
      icon: new URL("icons/icon-192.png", scope).href,
      badge: new URL("icons/icon-192.png", scope).href,
      tag: data.tag || "daily-plan",
      data: { url: data.url || scope.href },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || scope.href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        if (c.url.startsWith(scope.href)) { await c.focus(); (c as WindowClient).navigate(url); return; }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
