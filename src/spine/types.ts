import { z } from "zod";

// ============================================================================
// Data spine — the typed, body-free model the whole app stands on.
//
// Decision (design doc, Issue 2): we persist metadata + classification +
// evidence snippet ONLY. Full email bodies are never stored; they are fetched
// on demand from Gmail. RawMessage (see ingest/types) carries the body
// transiently for classification, then it is dropped — only `evidence` (a short
// quote justifying the call) survives into the spine.
// ============================================================================

// What the user owes the email, if anything.
export const ActionClass = z.enum(["needs_reply", "needs_action", "fyi", "ignore"]);
export type ActionClass = z.infer<typeof ActionClass>;

// Finer-grained kind of action. "needs_action" is not one thing (design doc /
// codex): a deadline is not a form is not an RSVP.
export const ActionType = z.enum(["reply", "deadline", "form", "rsvp", "other"]).nullable();
export type ActionType = z.infer<typeof ActionType>;

// Sender relationship — audience-adaptive (design decision 6). The label set is
// swapped per audience (students: professor/registrar/ta; pros: boss/client/...),
// but the spine only stores the resolved tag string + a coarse importance.
export const SenderImportance = z.enum(["high", "normal", "low"]);
export type SenderImportance = z.infer<typeof SenderImportance>;

export const POSITIVE_CLASSES: ReadonlySet<ActionClass> = new Set<ActionClass>([
  "needs_reply",
  "needs_action",
]);

// Is this email one the user actually owes action on?
export function isActionRequired(cls: ActionClass): boolean {
  return POSITIVE_CLASSES.has(cls);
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
  actionClass: ActionClass,
  actionType: ActionType,
  // 0..1; the only source of truth for the band.
  confidence: z.number().min(0).max(1),
  // Short quote from the email that justifies the call — powers the "why
  // flagged" trust line. NOT the full body.
  evidence: z.string().max(280),
  // ISO date if the email implies a deadline, else null.
  dueDate: z.string().nullable(),
  senderImportance: SenderImportance,
});
export type Classification = z.infer<typeof Classification>;

// Body-free email metadata persisted in the spine.
export interface EmailMeta {
  id: string;
  threadId: string;
  from: { name: string; email: string };
  subject: string;
  // Gmail-provided short snippet (not the full body).
  snippet: string;
  receivedAt: string; // ISO
  gmailLabelIds: string[];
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

export function toClassifiedEmail(meta: EmailMeta, classification: Classification): ClassifiedEmail {
  return { ...meta, classification, band: bandFor(classification.confidence) };
}

// Is this email currently snoozed (snoozedUntil set and still in the future)?
export function isSnoozed(email: ClassifiedEmail, now: Date = new Date()): boolean {
  if (!email.snoozedUntil) return false;
  const t = Date.parse(email.snoozedUntil);
  return !Number.isNaN(t) && t > now.getTime();
}
