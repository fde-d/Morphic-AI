import { describe, expect, it, vi } from "vitest";
import { GmailIngest } from "./gmail-ingest.js";
import { GmailHistoryGapError, GmailRateLimitError } from "./errors.js";
import type { GmailApi, GmailMessage, GmailThread, HistoryResult, MessageIdPage, Profile } from "./port.js";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

function message(id: string, threadId = `t-${id}`): GmailMessage {
  return {
    id,
    threadId,
    internalDate: "1751360400000",
    labelIds: ["INBOX"],
    snippet: `snippet ${id}`,
    payload: {
      mimeType: "text/plain",
      headers: [
        { name: "From", value: `Sender ${id} <${id}@uni.edu>` },
        { name: "Subject", value: `Subject ${id}` },
      ],
      body: { data: b64(`body ${id}`) },
    },
  };
}

// Configurable fake standing in for the Google SDK. Records call counts so tests
// can assert dedup and retry behavior.
class FakeGmail implements GmailApi {
  calls = { getMessage: 0, getProfile: 0, listInbox: 0, listHistory: 0 };
  constructor(
    private readonly opts: {
      profile?: Profile;
      inbox?: MessageIdPage;
      history?: HistoryResult | (() => HistoryResult);
      messages?: Record<string, GmailMessage>;
      profileFailFirst?: Error;
    } = {},
  ) {}

  async getProfile(): Promise<Profile> {
    this.calls.getProfile += 1;
    if (this.opts.profileFailFirst && this.calls.getProfile === 1) throw this.opts.profileFailFirst;
    return this.opts.profile ?? { emailAddress: "me@uni.edu", historyId: "1000" };
  }
  async listInboxMessageIds(): Promise<MessageIdPage> {
    this.calls.listInbox += 1;
    return this.opts.inbox ?? { refs: [] };
  }
  async listHistory(): Promise<HistoryResult> {
    this.calls.listHistory += 1;
    const h = this.opts.history;
    if (typeof h === "function") return h();
    if (!h) return { addedRefs: [], historyId: "1000" };
    return h;
  }
  async getMessage(id: string): Promise<GmailMessage> {
    this.calls.getMessage += 1;
    return this.opts.messages?.[id] ?? message(id);
  }
  async getThread(threadId: string): Promise<GmailThread> {
    return { id: threadId, messages: [message("only", threadId)] };
  }
}

const noSleep = { sleep: async () => {} };

describe("GmailIngest.poll", () => {
  it("full-syncs with no cursor and pins the cursor to the current historyId", async () => {
    const api = new FakeGmail({
      profile: { emailAddress: "me@uni.edu", historyId: "5555" },
      inbox: { refs: [{ id: "a", threadId: "t-a" }, { id: "b", threadId: "t-b" }] },
    });
    const batch = await new GmailIngest(api, noSleep).poll();
    expect(batch.messages.map((m) => m.meta.id)).toEqual(["a", "b"]);
    expect(batch.cursor).toBe("5555");
    expect(api.calls.listInbox).toBe(1);
  });

  it("returns an empty batch (still cursored) for an empty inbox", async () => {
    const api = new FakeGmail({ profile: { emailAddress: "me@uni.edu", historyId: "42" }, inbox: { refs: [] } });
    const batch = await new GmailIngest(api, noSleep).poll();
    expect(batch.messages).toEqual([]);
    expect(batch.cursor).toBe("42");
  });

  it("does incremental sync from a cursor via history.list", async () => {
    const api = new FakeGmail({
      history: { addedRefs: [{ id: "c", threadId: "t-c" }], historyId: "1010" },
    });
    const batch = await new GmailIngest(api, noSleep).poll("1000");
    expect(batch.messages.map((m) => m.meta.id)).toEqual(["c"]);
    expect(batch.cursor).toBe("1010");
    expect(api.calls.listInbox).toBe(0);
  });

  it("de-duplicates repeated message ids from history", async () => {
    const api = new FakeGmail({
      history: {
        addedRefs: [
          { id: "c", threadId: "t-c" },
          { id: "c", threadId: "t-c" },
        ],
        historyId: "1010",
      },
    });
    const batch = await new GmailIngest(api, noSleep).poll("1000");
    expect(batch.messages).toHaveLength(1);
    expect(api.calls.getMessage).toBe(1);
  });

  it("falls back to a full sync on a history gap", async () => {
    const api = new FakeGmail({
      history: () => {
        throw new GmailHistoryGapError();
      },
      profile: { emailAddress: "me@uni.edu", historyId: "9000" },
      inbox: { refs: [{ id: "z", threadId: "t-z" }] },
    });
    const batch = await new GmailIngest(api, noSleep).poll("1");
    expect(batch.cursor).toBe("9000");
    expect(batch.messages.map((m) => m.meta.id)).toEqual(["z"]);
    expect(api.calls.listInbox).toBe(1);
  });

  it("retries a rate-limited call and then succeeds", async () => {
    const api = new FakeGmail({
      profileFailFirst: new GmailRateLimitError(),
      profile: { emailAddress: "me@uni.edu", historyId: "77" },
      inbox: { refs: [] },
    });
    const batch = await new GmailIngest(api, { sleep: async () => {}, random: () => 0.1 }).poll();
    expect(batch.cursor).toBe("77");
    expect(api.calls.getProfile).toBe(2);
  });

  it("propagates a non-history error instead of masking it", async () => {
    const boom = new Error("kaboom");
    const api = new FakeGmail({
      history: () => {
        throw boom;
      },
    });
    await expect(new GmailIngest(api, noSleep).poll("1000")).rejects.toBe(boom);
  });
});
