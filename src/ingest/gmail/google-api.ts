import { google, type gmail_v1 } from "googleapis";
import type {
  GmailApi,
  GmailMessage,
  GmailPart,
  GmailThread,
  HistoryResult,
  MessageIdPage,
  MessageRef,
  Profile,
} from "./port.js";
import { GmailAuthError, GmailHistoryGapError, GmailRateLimitError } from "./errors.js";

type OAuthClient = InstanceType<typeof google.auth.OAuth2>;

// ============================================================================
// The real GmailApi: a thin adapter over the Google SDK. Its only jobs are to
// call the REST API and translate SDK responses/errors into our port types.
// Deliberately logic-free (all sync strategy lives in GmailIngest) so it needs
// no unit tests — the behavior worth testing is in the pure layers.
// ============================================================================

const PAGE_SIZE = 50;

export class GoogleGmailApi implements GmailApi {
  private readonly gmail: gmail_v1.Gmail;

  constructor(auth: OAuthClient) {
    this.gmail = google.gmail({ version: "v1", auth });
  }

  async getProfile(): Promise<Profile> {
    const res = await this.wrap(() => this.gmail.users.getProfile({ userId: "me" }));
    return { emailAddress: res.data.emailAddress ?? "", historyId: String(res.data.historyId ?? "") };
  }

  async listInboxMessageIds(pageToken?: string): Promise<MessageIdPage> {
    const res = await this.wrap(() =>
      this.gmail.users.messages.list({ userId: "me", labelIds: ["INBOX"], maxResults: PAGE_SIZE, pageToken }),
    );
    const refs = (res.data.messages ?? []).map((m) => ({ id: m.id ?? "", threadId: m.threadId ?? "" }));
    return { refs, nextPageToken: res.data.nextPageToken ?? undefined };
  }

  async listHistory(startHistoryId: string): Promise<HistoryResult> {
    const res = await this.wrap(
      () =>
        this.gmail.users.history.list({ userId: "me", startHistoryId, historyTypes: ["messageAdded"] }),
      { historyGapOn404: true },
    );
    const addedRefs: MessageRef[] = [];
    for (const h of res.data.history ?? []) {
      for (const added of h.messagesAdded ?? []) {
        const m = added.message;
        if (m?.id) addedRefs.push({ id: m.id, threadId: m.threadId ?? "" });
      }
    }
    return { addedRefs, historyId: String(res.data.historyId ?? startHistoryId) };
  }

  async getMessage(id: string): Promise<GmailMessage> {
    const res = await this.wrap(() => this.gmail.users.messages.get({ userId: "me", id, format: "full" }));
    return toPortMessage(res.data);
  }

  async getThread(threadId: string): Promise<GmailThread> {
    const res = await this.wrap(() =>
      this.gmail.users.threads.get({ userId: "me", id: threadId, format: "full" }),
    );
    return {
      id: res.data.id ?? threadId,
      historyId: res.data.historyId ?? undefined,
      messages: (res.data.messages ?? []).map(toPortMessage),
    };
  }

  private async wrap<T>(fn: () => Promise<T>, opts: { historyGapOn404?: boolean } = {}): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw translate(err, opts.historyGapOn404 ?? false);
    }
  }
}

function toPortMessage(m: gmail_v1.Schema$Message): GmailMessage {
  return {
    id: m.id ?? "",
    threadId: m.threadId ?? "",
    historyId: m.historyId ?? undefined,
    internalDate: m.internalDate ?? undefined,
    labelIds: m.labelIds ?? undefined,
    snippet: m.snippet ?? undefined,
    payload: m.payload ? toPortPart(m.payload) : undefined,
  };
}

function toPortPart(p: gmail_v1.Schema$MessagePart): GmailPart {
  return {
    mimeType: p.mimeType ?? undefined,
    filename: p.filename ?? undefined,
    headers: (p.headers ?? []).map((h) => ({ name: h.name ?? "", value: h.value ?? "" })),
    body: p.body ? { data: p.body.data ?? undefined, size: p.body.size ?? undefined } : undefined,
    parts: p.parts ? p.parts.map(toPortPart) : undefined,
  };
}

// Map SDK/HTTP failures onto the typed errors GmailIngest reacts to.
function translate(err: unknown, historyGapOn404: boolean): Error {
  const status = errStatus(err);
  const reason = errReason(err);

  if (status === 404 && historyGapOn404) return new GmailHistoryGapError();
  if (status === 401 || reason === "invalid_grant") return new GmailAuthError();
  if (
    status === 429 ||
    (typeof status === "number" && status >= 500) ||
    reason === "rateLimitExceeded" ||
    reason === "userRateLimitExceeded"
  ) {
    return new GmailRateLimitError(`Gmail rate limited (${status ?? reason})`, retryAfterMs(err));
  }
  return err instanceof Error ? err : new Error(String(err));
}

interface Gaxiosish {
  status?: number;
  code?: number | string;
  response?: {
    status?: number;
    headers?: Record<string, string | undefined>;
    data?: { error?: string | { errors?: Array<{ reason?: string }> } };
  };
}

function errStatus(err: unknown): number | undefined {
  const e = err as Gaxiosish;
  const raw = e.status ?? e.response?.status ?? e.code;
  const n = typeof raw === "string" ? Number(raw) : raw;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function errReason(err: unknown): string | undefined {
  const data = (err as Gaxiosish).response?.data?.error;
  if (typeof data === "string") return data; // token endpoint: { error: "invalid_grant" }
  return data?.errors?.[0]?.reason;
}

function retryAfterMs(err: unknown): number | undefined {
  const header = (err as Gaxiosish).response?.headers?.["retry-after"];
  if (!header) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) ? seconds * 1000 : undefined;
}
