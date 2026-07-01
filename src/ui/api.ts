import type { ClassifiedEmail } from "../spine/types.js";
import { ViewSpec } from "../viewspec/types.js";

// Thin client for the spine API (src/server/server.ts), proxied at /api in dev.

export interface EmailsResponse {
  emails: ClassifiedEmail[];
  cursor: string | null;
  syncedAt: string | null;
}

export interface SyncResponse {
  fetched: number;
  added: number;
  total: number;
}

// Raised on any non-2xx. status 401 means Gmail auth lapsed → prompt reconnect.
export class ApiError extends Error {
  constructor(readonly status: number, message = `API error ${status}`) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getEmails(): Promise<EmailsResponse> {
  const res = await fetch("/api/emails");
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as EmailsResponse;
}

export async function postSync(): Promise<SyncResponse> {
  const res = await fetch("/api/sync", { method: "POST" });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as SyncResponse;
}

// Ask the server (LLM) to turn an instruction into a view-spec. Returns null
// when the server couldn't build a view. zod re-validates the wire payload so a
// bad response can't reach the renderer.
export async function postViewSpec(instruction: string): Promise<ViewSpec | null> {
  const res = await fetch("/api/viewspec", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ instruction }),
  });
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { spec: unknown };
  if (body.spec == null) return null;
  const parsed = ViewSpec.safeParse(body.spec);
  return parsed.success ? parsed.data : null;
}

// The server's VAPID public key, or null when push isn't configured (T8) —
// the UI hides the enable-notifications control in that case.
export async function getPushKey(): Promise<string | null> {
  const res = await fetch("/api/push/key");
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { key: string | null };
  return body.key;
}

// Register this browser for push (T8). `subscription` is PushSubscription.toJSON().
export async function postPushSubscription(subscription: unknown): Promise<void> {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription),
  });
  if (!res.ok) throw new ApiError(res.status);
}

export type ActionKind = "done" | "archive" | "snooze";

export interface ActionResult {
  kind: ActionKind;
  id: string;
  snoozedUntil?: string;
}

// Perform a write action on a queued email (T7). done/archive write back to
// Gmail; snooze is spine-only. Throws ApiError on failure so the caller can roll
// back its optimistic UI update.
export async function postAction(id: string, kind: ActionKind, snoozeUntil?: string): Promise<ActionResult> {
  const res = await fetch("/api/action", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, kind, snoozeUntil }),
  });
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as ActionResult;
}
