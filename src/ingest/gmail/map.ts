import { makeEmailMeta, type EmailMeta } from "../../spine/types.js";
import type { RawMessage } from "../types.js";
import type { GmailHeader, GmailMessage, GmailPart, GmailThread } from "./port.js";

// ============================================================================
// Pure translation from Gmail's message shape into our RawMessage. The body is
// decoded here for classification and never persisted — only metadata + the
// classifier's evidence snippet survive into the spine (spine invariant).
// Kept side-effect-free so every branch (multipart, missing header, no text
// part, thread context) is unit-testable without the SDK.
// ============================================================================

function header(headers: GmailHeader[] | undefined, name: string): string {
  const h = headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value ?? "";
}

// Parse an RFC 5322 From value: `Name <a@b.com>`, `"Name" <a@b.com>`, or bare
// `a@b.com`. Falls back gracefully so a malformed header never throws.
export function parseFrom(value: string): { name: string; email: string } {
  const angle = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (angle) {
    const name = stripQuotes(angle[1] ?? "").trim();
    const email = (angle[2] ?? "").trim();
    return { name: name || email, email };
  }
  const email = value.trim();
  return { name: email, email };
}

function stripQuotes(s: string): string {
  return s.replace(/^"(.*)"$/, "$1");
}

function decodeBase64Url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

// Depth-first search for the first text/plain body. Prefers text/plain over
// text/html (we never render HTML); returns "" when the message carries no
// decodable text part (caller falls back to the snippet).
export function extractPlainText(payload: GmailPart | undefined): string {
  if (!payload) return "";
  const found = findPart(payload, "text/plain");
  if (found?.body?.data) return decodeBase64Url(found.body.data);
  return "";
}

function findPart(part: GmailPart, mimeType: string): GmailPart | undefined {
  if (part.mimeType === mimeType && part.body?.data) return part;
  for (const child of part.parts ?? []) {
    const hit = findPart(child, mimeType);
    if (hit) return hit;
  }
  return undefined;
}

export function toEmailMeta(msg: GmailMessage): EmailMeta {
  const headers = msg.payload?.headers;
  // EmailMeta is now the Gmail specialization of the neutral Item (E2).
  // makeEmailMeta fills the neutral slots (title, parties, timestamps, sourceRef,
  // payload) from these flat Gmail fields and keeps the flat views in sync.
  return makeEmailMeta({
    id: msg.id,
    threadId: msg.threadId,
    from: parseFrom(header(headers, "From")),
    subject: header(headers, "Subject"),
    snippet: msg.snippet ?? "",
    receivedAt: receivedAt(msg),
    gmailLabelIds: msg.labelIds ?? [],
  });
}

function receivedAt(msg: GmailMessage): string {
  if (msg.internalDate) {
    const ms = Number(msg.internalDate);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  const dateHeader = header(msg.payload?.headers, "Date");
  const parsed = Date.parse(dateHeader);
  return Number.isNaN(parsed) ? new Date(0).toISOString() : new Date(parsed).toISOString();
}

// The body text for classification: the text/plain part, or the Gmail snippet
// when the message has no plain part (better a short preview than nothing).
export function bodyText(msg: GmailMessage): string {
  return extractPlainText(msg.payload) || (msg.snippet ?? "");
}

// Build the full RawMessage. When the thread is supplied, thread context is the
// other messages in the thread (oldest first) — thread-level classification
// needs to know whether the user already replied (design decision 5 / codex).
export function toRawMessage(msg: GmailMessage, thread?: GmailThread): RawMessage {
  const meta = toEmailMeta(msg);
  const context = (thread?.messages ?? [])
    .filter((m) => m.id !== msg.id)
    .sort((a, b) => Number(a.internalDate ?? 0) - Number(b.internalDate ?? 0))
    .map((m) => ({
      from: header(m.payload?.headers, "From"),
      body: bodyText(m),
    }));

  return { meta, body: bodyText(msg), threadContext: context };
}
