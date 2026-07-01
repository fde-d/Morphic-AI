/// <reference lib="WebWorker" />
import { precacheAndRoute } from "workbox-precaching";

// Custom service worker (T8). We left vite-plugin-pwa's generateSW mode for
// injectManifest solely to add the push handlers below; precaching keeps the
// same offline behavior the generated worker had.
declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

precacheAndRoute(self.__WB_MANIFEST);

// Match registerType: "autoUpdate" — a new worker takes over immediately.
self.addEventListener("install", () => {
  void self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Server-sent PushPayload (src/notify/types.ts): { title, body, tag, url }.
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload: { title?: string; body?: string; tag?: string; url?: string };
  try {
    payload = event.data.json() as typeof payload;
  } catch {
    return; // not our payload shape — show nothing rather than garbage
  }
  event.waitUntil(
    self.registration.showNotification(payload.title ?? "Gmail Triage", {
      body: payload.body ?? "",
      tag: payload.tag, // same-tag notifications replace instead of stacking
      icon: "/icon.svg",
      data: { url: payload.url ?? "/" },
    }),
  );
});

// Tap → focus an open app window if there is one, else open a new one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows[0];
      if (open) {
        void open.navigate(url);
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
