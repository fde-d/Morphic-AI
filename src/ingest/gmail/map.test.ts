import { describe, expect, it } from "vitest";
import { bodyText, extractPlainText, parseFrom, toEmailMeta, toRawMessage } from "./map.js";
import type { GmailMessage, GmailPart } from "./port.js";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

describe("parseFrom", () => {
  it("parses name + email in angle brackets", () => {
    expect(parseFrom("Prof. Ada Lovelace <ada@uni.edu>")).toEqual({
      name: "Prof. Ada Lovelace",
      email: "ada@uni.edu",
    });
  });

  it("strips surrounding quotes from the display name", () => {
    expect(parseFrom('"Registrar, Office" <reg@uni.edu>')).toEqual({
      name: "Registrar, Office",
      email: "reg@uni.edu",
    });
  });

  it("falls back to the email as the name for a bare address", () => {
    expect(parseFrom("noreply@uni.edu")).toEqual({ name: "noreply@uni.edu", email: "noreply@uni.edu" });
  });
});

describe("extractPlainText", () => {
  it("decodes a top-level text/plain body", () => {
    const payload: GmailPart = { mimeType: "text/plain", body: { data: b64("hello world") } };
    expect(extractPlainText(payload)).toBe("hello world");
  });

  it("finds the text/plain part inside a multipart/alternative", () => {
    const payload: GmailPart = {
      mimeType: "multipart/alternative",
      parts: [
        { mimeType: "text/html", body: { data: b64("<b>hi</b>") } },
        { mimeType: "text/plain", body: { data: b64("plain hi") } },
      ],
    };
    expect(extractPlainText(payload)).toBe("plain hi");
  });

  it("returns empty string when there is no plain part", () => {
    const payload: GmailPart = { mimeType: "text/html", body: { data: b64("<b>hi</b>") } };
    expect(extractPlainText(payload)).toBe("");
  });
});

function msg(over: Partial<GmailMessage> = {}): GmailMessage {
  return {
    id: "m1",
    threadId: "t1",
    internalDate: "1751360400000", // 2025-07-01T09:00:00Z
    labelIds: ["INBOX", "UNREAD"],
    snippet: "preview text",
    payload: {
      mimeType: "text/plain",
      headers: [
        { name: "From", value: "Prof. Ada <ada@uni.edu>" },
        { name: "Subject", value: "Exam slot" },
      ],
      body: { data: b64("Please confirm your exam slot.") },
    },
    ...over,
  };
}

describe("toEmailMeta", () => {
  it("maps headers, labels, snippet, and internalDate to ISO", () => {
    const meta = toEmailMeta(msg());
    expect(meta.from).toEqual({ name: "Prof. Ada", email: "ada@uni.edu" });
    expect(meta.subject).toBe("Exam slot");
    expect(meta.gmailLabelIds).toEqual(["INBOX", "UNREAD"]);
    expect(meta.snippet).toBe("preview text");
    expect(meta.receivedAt).toBe("2025-07-01T09:00:00.000Z");
  });

  it("falls back to the Date header when internalDate is absent", () => {
    const meta = toEmailMeta(
      msg({
        internalDate: undefined,
        payload: { headers: [{ name: "Date", value: "Tue, 01 Jul 2025 09:00:00 +0000" }] },
      }),
    );
    expect(meta.receivedAt).toBe("2025-07-01T09:00:00.000Z");
  });
});

describe("bodyText", () => {
  it("uses the plain part when present", () => {
    expect(bodyText(msg())).toBe("Please confirm your exam slot.");
  });

  it("falls back to the snippet when there is no decodable body", () => {
    expect(bodyText(msg({ payload: { mimeType: "text/html", body: { data: b64("<b>x</b>") } } }))).toBe(
      "preview text",
    );
  });
});

describe("toRawMessage", () => {
  it("carries the body transiently and builds oldest-first thread context, excluding itself", () => {
    const target = msg({ id: "m2", internalDate: "1751360400000" });
    const older = msg({
      id: "m1",
      internalDate: "1751356800000", // one hour earlier
      payload: {
        headers: [{ name: "From", value: "Student <me@uni.edu>" }],
        mimeType: "text/plain",
        body: { data: b64("my earlier reply") },
      },
    });
    const raw = toRawMessage(target, { id: "t1", messages: [target, older] });

    expect(raw.body).toBe("Please confirm your exam slot.");
    expect(raw.threadContext).toEqual([{ from: "Student <me@uni.edu>", body: "my earlier reply" }]);
  });

  it("yields empty thread context for a single-message thread", () => {
    const raw = toRawMessage(msg(), { id: "t1", messages: [msg()] });
    expect(raw.threadContext).toEqual([]);
  });
});
