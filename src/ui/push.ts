// Browser-side push plumbing for T8, kept out of the component so the pure
// part is unit-testable in jsdom (which has no PushManager).

// PushManager.subscribe wants the VAPID key as a Uint8Array, but the server
// hands it out in URL-safe base64. Standard conversion.
export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

// Push needs a service worker + the Push and Notification APIs. iOS Safari
// only exposes these to an installed (home-screen) PWA, so "unsupported" here
// can mean "open the installed app instead of the tab".
export function pushSupported(): boolean {
  return (
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  );
}

// Ask permission and subscribe this browser. Returns the subscription JSON to
// POST to the server, or null if the user declined.
export async function subscribeToPush(vapidPublicKey: string): Promise<unknown | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
  });
  return subscription.toJSON();
}

// Is this browser already subscribed?
export async function hasPushSubscription(): Promise<boolean> {
  const registration = await navigator.serviceWorker.ready;
  return (await registration.pushManager.getSubscription()) !== null;
}
