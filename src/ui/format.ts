import type { ActionType, ConfidenceBand, SenderImportance } from "../spine/types.js";

// ============================================================================
// Pure presentation helpers. Every rule the card renders lives here, isolated
// from React so it is unit-testable and lives in exactly one place. Color is
// never the only signal (a11y, design decision) — each helper returns a text
// label alongside its tone.
// ============================================================================

const DAY_MS = 86_400_000;

export type DueTone = "overdue" | "today" | "week" | "later";
export interface DuePill {
  tone: DueTone;
  label: string;
}

// Turn a due date into the pill shown top-right of a card. `null` when the email
// implies no deadline. Design: red=today/overdue, amber=this week.
export function duePill(dueISO: string | null, now: Date = new Date()): DuePill | null {
  if (!dueISO) return null;
  const due = Date.parse(dueISO);
  if (Number.isNaN(due)) return null;

  // Compare calendar days, not raw 24h windows, so "due 11pm tonight" reads Today.
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDue = startOfDay(due);
  const days = Math.round((startOfDue - startOfToday) / DAY_MS);

  if (days < 0) return { tone: "overdue", label: "Overdue" };
  if (days === 0) return { tone: "today", label: "Today" };
  if (days <= 7) return { tone: "week", label: days === 1 ? "Tomorrow" : `In ${days} days` };
  return { tone: "later", label: shortDate(due) };
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export interface BandDisplay {
  tone: "high" | "medium" | "low";
  label: string;
  // Borderline calls (medium/low) invite the user to verify by opening the real
  // email — the card wires this into a "tap to check" affordance (design Pass-3).
  actionable: boolean;
}

// The confidence dot + its always-present text (never color-only). Borderline
// items stay in the queue marked "not sure" (design Pass-3, recall-first).
export function bandDisplay(band: ConfidenceBand): BandDisplay {
  switch (band) {
    case "high":
      return { tone: "high", label: "High confidence", actionable: false };
    case "medium":
      return { tone: "medium", label: "Not sure", actionable: true };
    case "low":
      return { tone: "low", label: "Low confidence", actionable: true };
  }
}

// The exact classifier certainty as a percent, e.g. 0.72 → "72%". Shown next to
// the band so a user sanity-checking a call sees the real number, not just the
// coarse bucket (T9 trust). Clamped to 0..100.
export function confidencePct(score: number): string {
  const pct = Math.round(Math.min(1, Math.max(0, score)) * 100);
  return `${pct}%`;
}

// Sender importance tag. Audience-adaptive label set (design decision 6) is not
// yet in the spine, so v1 renders the coarse importance the classifier stores.
// When a resolved role string lands in the spine, swap it in here only.
export function importanceLabel(imp: SenderImportance): string {
  switch (imp) {
    case "high":
      return "Important sender";
    case "normal":
      return "Contact";
    case "low":
      return "Low priority";
  }
}

// The action-type chip. `null` (no specific action kind) renders no chip.
export function actionTypeLabel(actionType: ActionType): string | null {
  switch (actionType) {
    case "reply":
      return "Reply";
    case "deadline":
      return "Deadline";
    case "form":
      return "Form";
    case "rsvp":
      return "RSVP";
    case "other":
      return "Action";
    case null:
      return null;
  }
}
