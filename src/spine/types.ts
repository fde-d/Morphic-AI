import { z } from "zod";
import type { Item } from "./item.js";
import { Party } from "./item.js";

// ============================================================================
// Data spine — the typed, body-free model the whole app stands on.
//
// Decision (design doc, Issue 2): we persist metadata + classification +
// evidence snippet ONLY. Full email bodies are never stored; they are fetched
// on demand from Gmail. RawMessage (see ingest/types) carries the body
// transiently for classification, then it is dropped — only `evidence` (a short
// quote justifying the call) survives into the spine.
//
// E2 (fde-engine.md): the email types below are now the Gmail SPECIALIZATION of
// the vendor-neutral `Item` (src/spine/item.ts). EmailMeta IS an
// `Item<GmailPayload>` — it carries every neutral slot (id, vendorId,
// objectType, title, parties, timestamps, sourceRef, payload) AND, for backward
// compatibility, the flat email fields (from, subject, snippet, receivedAt,
// threadId, gmailLabelIds) the existing Gmail consumers read. The flat fields
// are views onto the neutral slots (subject→title, from→parties[0],
// receivedAt→createdAt); the mapper (ingest/gmail/map.ts) keeps them in sync.
// This is the strangler seam: new engine code stands on Item, the shipping Gmail
// app keeps reading the flat fields, and nothing had to change at once.
// ============================================================================

// Gmail's legacy action-class vocabulary. Kept as a precise enum because the
// Gmail eval corpus and default ViewSpec still want the old literal union.
export const GMAIL_ACTION_CLASS_VALUES = [
  "needs_reply",
  "needs_action",
  "fyi",
  "ignore",
] as const;
export const ActionClass = z.enum(GMAIL_ACTION_CLASS_VALUES);
export type ActionClass = z.infer<typeof ActionClass>;
export type ClassificationLabel = string;

// Finer-grained kind of action. "needs_action" is not one thing (design doc /
// codex): a deadline is not a form is not an RSVP.
export const ActionType = z.enum(["reply", "deadline", "form", "rsvp", "other"]).nullable();
export type ActionType = z.infer<typeof ActionType>;

const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;

export function isValidDueDate(value: string): boolean {
  const m = ISO_DATE_PREFIX.exec(value);
  if (!m) return false;

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const normalized = new Date(Date.UTC(year, month - 1, day));
  if (
    normalized.getUTCFullYear() !== year ||
    normalized.getUTCMonth() !== month - 1 ||
    normalized.getUTCDate() !== day
  ) {
    return false;
  }

  return !Number.isNaN(Date.parse(value));
}

const DueDate = z
  .string()
  .refine(isValidDueDate, "dueDate must be an ISO date (YYYY-MM-DD) or ISO date-time")
  .nullable();

// Sender relationship — audience-adaptive (design decision 6). The label set is
// swapped per audience (students: professor/registrar/ta; pros: boss/client/...),
// but the spine only stores the resolved tag string + a coarse importance.
export const SenderImportance = z.enum(["high", "normal", "low"]);
export type SenderImportance = z.infer<typeof SenderImportance>;

export const POSITIVE_CLASSES: ReadonlySet<string> = new Set<string>([
  "needs_reply",
  "needs_action",
  "stalled_deal",
  "overdue_task",
  "unanswered_ticket",
]);

// Is this item one the user actually owes action on? Classification labels are
// manifest-derived, so callers may pass the active manifest's positive set.
// The default keeps the known Gmail and HubSpot regression labels actionable.
export function isActionRequired(
  cls: ClassificationLabel,
  positiveClasses: ReadonlySet<string> = POSITIVE_CLASSES,
): boolean {
  return positiveClasses.has(cls);
}

// Confidence band drives UX placement (design Pass-3): borderline items stay in
// the queue, marked. Bands are derived from the raw 0..1 score so the
// thresholds live in exactly one place.
export const CONFIDENCE_HIGH = 0.8;
export const CONFIDENCE_LOW = 0.5;

export const ConfidenceBand = z.enum(["high", "medium", "low"]);
export type ConfidenceBand = z.infer<typeof ConfidenceBand>;

export function bandFor(score: number): ConfidenceBand {
  if (score >= CONFIDENCE_HIGH) return "high";
  if (score >= CONFIDENCE_LOW) return "medium";
  return "low";
}

// The model's verdict on a single email/thread.
export const Classification = z.object({
  // Manifest-defined enrichment label. Gmail's manifest still uses ActionClass;
  // HubSpot can now store labels such as overdue_task / stalled_deal.
  actionClass: z.string().min(1),
  actionType: ActionType,
  // 0..1; the only source of truth for the band.
  confidence: z.number().min(0).max(1),
  // Short quote from the email that justifies the call — powers the "why
  // flagged" trust line. NOT the full body.
  evidence: z.string().trim().min(1).max(280),
  // ISO date if the email implies a deadline, else null.
  dueDate: DueDate,
  senderImportance: SenderImportance,
});
export type Classification = z.infer<typeof Classification>;

// The Gmail-specific payload of the neutral Item. Everything email-shaped that
// the neutral slots don't carry lives here (the spine's no-body invariant still
// holds — no `body`, only the Gmail snippet preview). E-M's manifest would map
// the raw Gmail fields onto Item slots; these are the leftovers that stay in
// payload.
export const GmailPayload = z.object({
  threadId: z.string(),
  // Gmail-provided short snippet (not the full body).
  snippet: z.string(),
  gmailLabelIds: z.array(z.string()),
});
export type GmailPayload = z.infer<typeof GmailPayload>;

// Body-free email metadata persisted in the spine — the Gmail specialization of
// the neutral Item (see header). It IS an `Item<GmailPayload>`: the neutral
// slots come first, and the flat email fields below are duplicated views onto
// those slots so existing Gmail consumers (viewspec, ui, notify, actions) keep
// compiling. New engine code should read the neutral slots / payload instead.
export interface EmailMeta extends Item<GmailPayload> {
  vendorId: "gmail";
  objectType: "message";
  // ---- flat email views (kept for the shipping Gmail app) ----
  // Sender — mirrors parties[0]. Gmail has exactly one sender.
  from: { name: string; email: string };
  // Subject — mirrors `title`.
  subject: string;
  // Gmail-provided short snippet — mirrors payload.snippet.
  snippet: string;
  // Received time — mirrors `createdAt`.
  receivedAt: string; // ISO
  // Gmail label ids — mirrors payload.gmailLabelIds.
  gmailLabelIds: string[];
  // Gmail thread id — mirrors payload.threadId.
  threadId: string;
}

// The zod schema for a persisted Gmail Item: neutral Item slots (with the
// GmailPayload validated) PLUS the flat email views. Keeps zod the trust
// boundary for the strangler shape too.
export const EmailMeta = z.object({
  id: z.string().min(1),
  vendorId: z.literal("gmail"),
  objectType: z.literal("message"),
  title: z.string(),
  parties: z.array(Party),
  createdAt: z.string(),
  updatedAt: z.string(),
  dueDate: z.string().optional(),
  status: z.string().optional(),
  sourceRef: z.string(),
  payload: GmailPayload,
  from: z.object({ name: z.string(), email: z.string() }),
  subject: z.string(),
  snippet: z.string(),
  receivedAt: z.string(),
  gmailLabelIds: z.array(z.string()),
  threadId: z.string(),
}) satisfies z.ZodType<EmailMeta>;

// The flat email fields a caller supplies; the neutral Item slots are derived
// from them. This is the ONE place that maps Gmail's shape onto the neutral
// slots, so the Gmail mapper, the mock ingest, the eval corpus, and tests all
// build a valid Item<GmailPayload> the same way instead of each re-listing the
// slots. sourceRef defaults to a Gmail deep link.
export interface GmailEmailFields {
  id: string;
  threadId: string;
  from: { name: string; email: string };
  subject: string;
  snippet: string;
  receivedAt: string; // ISO
  gmailLabelIds: string[];
  sourceRef?: string;
}

// Build a full EmailMeta (neutral Item slots + flat email views) from the flat
// Gmail fields. subject→title, from→parties[0], receivedAt→createdAt/updatedAt.
export function makeEmailMeta(f: GmailEmailFields): EmailMeta {
  return {
    id: f.id,
    vendorId: "gmail",
    objectType: "message",
    title: f.subject,
    parties: [{ name: f.from.name, ...(f.from.email ? { email: f.from.email } : {}) }],
    createdAt: f.receivedAt,
    updatedAt: f.receivedAt,
    sourceRef: f.sourceRef ?? `https://mail.google.com/mail/#all/${f.id}`,
    payload: { threadId: f.threadId, snippet: f.snippet, gmailLabelIds: f.gmailLabelIds },
    from: f.from,
    subject: f.subject,
    snippet: f.snippet,
    receivedAt: f.receivedAt,
    gmailLabelIds: f.gmailLabelIds,
    threadId: f.threadId,
  };
}

// What lives in the spine: metadata + the verdict. No body.
export interface ClassifiedEmail extends EmailMeta {
  classification: Classification;
  band: ConfidenceBand;
  // ISO time this email is snoozed until, if the user snoozed it (T7). While set
  // and in the future, the email is hidden from every view and re-surfaces on
  // its own once the time passes — Gmail has no native snooze, so this is our
  // own layer over the spine, not a Gmail write.
  snoozedUntil?: string;
}

// Accepts either a full EmailMeta or just the flat Gmail fields (GmailEmail
// fields) — the latter is normalized into a complete Item<GmailPayload> via
// makeEmailMeta. Taking the flat shape here keeps every existing caller that
// builds an email from its raw fields working through the strangler migration
// without re-listing the neutral slots. A full EmailMeta already satisfies
// GmailEmailFields, so passing one is idempotent.
export function toClassifiedEmail(
  meta: GmailEmailFields,
  classification: Classification,
): ClassifiedEmail {
  const full = makeEmailMeta(meta);
  return { ...full, classification, band: bandFor(classification.confidence) };
}

// Is this email currently snoozed (snoozedUntil set and still in the future)?
export function isSnoozed(email: ClassifiedEmail, now: Date = new Date()): boolean {
  if (!email.snoozedUntil) return false;
  const t = Date.parse(email.snoozedUntil);
  return !Number.isNaN(t) && t > now.getTime();
}
