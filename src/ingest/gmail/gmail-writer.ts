import { google, type gmail_v1 } from "googleapis";
import type { GmailWriter } from "../../actions/writer.js";
import { GmailAuthError, GmailRateLimitError } from "./errors.js";

type OAuthClient = InstanceType<typeof google.auth.OAuth2>;

// The real GmailWriter: a thin adapter over threads.modify, matching the
// logic-free style of GoogleGmailApi (the read side). All action orchestration
// lives in actions/apply.ts; this only calls the REST API and maps failures onto
// the same typed errors the poller already handles, so an expired token surfaces
// the reconnect banner instead of a raw 401.
export class GoogleGmailWriter implements GmailWriter {
  private readonly gmail: gmail_v1.Gmail;

  constructor(auth: OAuthClient) {
    this.gmail = google.gmail({ version: "v1", auth });
  }

  async modifyThread(threadId: string, add: readonly string[], remove: readonly string[]): Promise<void> {
    try {
      await this.gmail.users.threads.modify({
        userId: "me",
        id: threadId,
        requestBody: { addLabelIds: [...add], removeLabelIds: [...remove] },
      });
    } catch (err) {
      throw translate(err);
    }
  }
}

function translate(err: unknown): Error {
  const status = errStatus(err);
  if (status === 401 || status === 403) return new GmailAuthError();
  if (status === 429 || (typeof status === "number" && status >= 500)) {
    return new GmailRateLimitError(`Gmail rate limited (${status})`);
  }
  return err instanceof Error ? err : new Error(String(err));
}

function errStatus(err: unknown): number | undefined {
  const e = err as { status?: number; code?: number | string; response?: { status?: number } };
  const raw = e.status ?? e.response?.status ?? e.code;
  const n = typeof raw === "string" ? Number(raw) : raw;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}
