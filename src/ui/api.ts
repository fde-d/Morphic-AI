import type { ClassifiedEmail } from "../spine/types.js";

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
