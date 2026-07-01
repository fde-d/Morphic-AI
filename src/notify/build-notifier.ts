import webpush from "web-push";
import type { NotifyState } from "./state.js";
import type { Notifier } from "./types.js";
import { MockNotifier } from "./types.js";
import { WebPushNotifier } from "./web-push-notifier.js";

// Pick the notifier from the environment, mirroring buildWriter/buildGenerator.
// Real Web Push needs a VAPID key pair (`npx web-push generate-vapid-keys`);
// without one (or with NOTIFY=mock) notifications are recorded in-process so
// the digest/push flows still run end to end in local dogfooding and CI.
export function buildNotifier(state: NotifyState, env: NodeJS.ProcessEnv = process.env): Notifier {
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  if (env.NOTIFY === "mock" || !publicKey || !privateKey) return new MockNotifier();

  const subject = env.VAPID_SUBJECT || "mailto:triage@example.com";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return new WebPushNotifier(state, (sub, body) => webpush.sendNotification(sub, body));
}

// The key the browser subscribes with, or null when push isn't configured
// (the UI hides the enable button in that case).
export function vapidPublicKey(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.NOTIFY === "mock") return null;
  return env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY : null;
}
