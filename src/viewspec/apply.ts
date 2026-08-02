import { isValidDueDate, type ClassifiedEmail } from "../spine/types.js";
import type { GroupBy, SortSpec, ViewFilter, ViewSpec } from "./types.js";

// ============================================================================
// applyViewSpec — the pure, deterministic renderer core. Takes a view-spec +
// the classified spine and returns a flat, ordered view model: layout hint +
// groups + a total count. No React, no fetch, no clock reads except the one
// injected `now`. This is where the malleable inbox is actually computed, and
// it is fully unit-testable in isolation (design Test Coverage: viewspec/apply).
//
// Pipeline: filter -> group -> sort within each group -> order the groups.
// Nothing is invented and nothing outside the filter is shown; unlike the
// classifier the view layer is allowed to hide, because the "Everything else"
// escape hatch (T1) still holds whatever a view filters out.
// ============================================================================

export interface ViewGroup {
  // Stable key for React and for grouping identity.
  key: string;
  // Human label for the group header (e.g. "Needs reply", "Jul 3").
  label: string;
  emails: ClassifiedEmail[];
}

export interface ViewModel {
  title: string;
  layout: ViewSpec["layout"];
  groups: ViewGroup[];
  // Total emails across all groups after filtering.
  total: number;
}

export function applyViewSpec(
  spec: ViewSpec,
  emails: readonly ClassifiedEmail[],
  now: Date = new Date(),
): ViewModel {
  const kept = emails.filter((e) => matchesFilter(e, spec.filter, now));
  const grouped = group(kept, spec.groupBy);
  for (const g of grouped) g.emails.sort(comparator(spec.sort));
  grouped.sort(compareGroups(spec.groupBy));
  return { title: spec.title, layout: spec.layout, groups: grouped, total: kept.length };
}

// ----------------------------------------------------------------------------
// Filter
// ----------------------------------------------------------------------------

function matchesFilter(e: ClassifiedEmail, f: ViewFilter, now: Date): boolean {
  const c = e.classification;
  if (f.classes && !(f.classes as readonly string[]).includes(c.actionClass)) return false;
  // actionType is nullable on the spine (an email may have no specific type);
  // the manifest-derived catalog lists only the concrete types, so a null-typed
  // email never satisfies an actionTypes filter — same semantics as before E5.
  if (f.actionTypes && (c.actionType === null || !f.actionTypes.includes(c.actionType)))
    return false;
  if (f.importance && !f.importance.includes(c.senderImportance)) return false;
  if (f.bands && !f.bands.includes(e.band)) return false;
  if (f.hasDueDate !== undefined && f.hasDueDate !== hasDueDate(c.dueDate)) return false;
  if (f.overdue !== undefined && f.overdue !== isOverdue(c.dueDate, now)) return false;
  if (f.dueWithinDays !== undefined && f.overdue !== true) {
    const days = daysUntil(c.dueDate, now);
    // Undated emails never satisfy a "due within N days" constraint.
    if (days === null || days < 0 || days > f.dueWithinDays) return false;
  }
  return true;
}

// Whole days from `now` to the due date; null when undated or unparseable.
function daysUntil(dueISO: string | null, now: Date): number | null {
  const t = dueTime(dueISO);
  if (t === null) return null;
  const MS_PER_DAY = 86_400_000;
  return Math.floor((t - now.getTime()) / MS_PER_DAY);
}

function hasDueDate(dueISO: string | null): boolean {
  return dueTime(dueISO) !== null;
}

function isOverdue(dueISO: string | null, now: Date): boolean {
  const days = daysUntil(dueISO, now);
  return days !== null && days < 0;
}

function dueTime(dueISO: string | null): number | null {
  if (!dueISO || !isValidDueDate(dueISO)) return null;
  const t = Date.parse(dueISO);
  return Number.isNaN(t) ? null : t;
}

// ----------------------------------------------------------------------------
// Group
// ----------------------------------------------------------------------------

const CLASS_LABEL: Record<string, string> = {
  needs_reply: "Needs reply",
  needs_action: "Needs action",
  fyi: "FYI",
  ignore: "Ignore",
};
const TYPE_LABEL: Record<string, string> = {
  reply: "Reply",
  deadline: "Deadline",
  form: "Form",
  rsvp: "RSVP",
  other: "Other",
};
const IMPORTANCE_LABEL: Record<string, string> = {
  high: "Important",
  normal: "Normal",
  low: "Low priority",
};
const BAND_LABEL: Record<string, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Not sure",
};

function group(emails: ClassifiedEmail[], by: GroupBy): ViewGroup[] {
  if (by === "none") {
    return [{ key: "all", label: "All", emails: [...emails] }];
  }
  const byKey = new Map<string, ViewGroup>();
  for (const e of emails) {
    const [key, label] = groupKey(e, by);
    let g = byKey.get(key);
    if (!g) {
      g = { key, label, emails: [] };
      byKey.set(key, g);
    }
    g.emails.push(e);
  }
  return [...byKey.values()];
}

function groupKey(e: ClassifiedEmail, by: GroupBy): [string, string] {
  const c = e.classification;
  switch (by) {
    case "actionClass":
      return [c.actionClass, CLASS_LABEL[c.actionClass] ?? c.actionClass];
    case "actionType": {
      const t = c.actionType ?? "none";
      return [t, c.actionType ? (TYPE_LABEL[c.actionType] ?? c.actionType) : "No type"];
    }
    case "senderImportance":
      return [c.senderImportance, IMPORTANCE_LABEL[c.senderImportance] ?? c.senderImportance];
    case "band":
      return [e.band, BAND_LABEL[e.band] ?? e.band];
    case "dueDate": {
      const day = hasDueDate(c.dueDate) ? c.dueDate!.slice(0, 10) : "undated";
      return [day, day === "undated" ? "No date" : dayLabel(day)];
    }
    default:
      return ["all", "All"];
  }
}

function dayLabel(day: string): string {
  const t = Date.parse(day);
  if (Number.isNaN(t)) return day;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ----------------------------------------------------------------------------
// Sort (within a group)
// ----------------------------------------------------------------------------

function comparator(sort: SortSpec): (a: ClassifiedEmail, b: ClassifiedEmail) => number {
  const dir = sort.direction === "asc" ? 1 : -1;
  return (a, b) => dir * rank(a, sort) - dir * rank(b, sort) || tieBreak(a, b, sort);
}

// A single numeric/string key per email for the chosen field. Missing values
// (undated) always sort last regardless of direction, so a "soonest first" view
// never leads with a dateless email.
function rank(e: ClassifiedEmail, sort: SortSpec): number {
  const c = e.classification;
  switch (sort.field) {
    case "dueDate":
      return dateRank(c.dueDate, sort.direction);
    case "receivedAt":
      return dateRank(e.receivedAt, sort.direction);
    case "confidence":
      return c.confidence;
    case "sender":
      return 0; // string field — handled entirely in tieBreak
  }
}

function tieBreak(a: ClassifiedEmail, b: ClassifiedEmail, sort: SortSpec): number {
  if (sort.field === "sender") {
    const dir = sort.direction === "asc" ? 1 : -1;
    return dir * senderName(a).localeCompare(senderName(b));
  }
  // Stable secondary: more confident first.
  return b.classification.confidence - a.classification.confidence;
}

function senderName(e: ClassifiedEmail): string {
  return (e.from.name || e.from.email).toLowerCase();
}

// Turn a date into a sortable number. Missing/invalid dates are pushed to the
// end of the list for BOTH directions by flipping their sentinel with `dir`.
function dateRank(iso: string | null, dir: "asc" | "desc"): number {
  const t = dueTime(iso);
  if (t === null) return dir === "asc" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  return t;
}

// ----------------------------------------------------------------------------
// Order the groups
// ----------------------------------------------------------------------------

// Ordered priority for categorical group axes; unlisted keys fall to the end.
const GROUP_ORDER: Partial<Record<GroupBy, string[]>> = {
  actionClass: ["needs_reply", "needs_action", "fyi", "ignore"],
  senderImportance: ["high", "normal", "low"],
  band: ["high", "medium", "low"],
  actionType: ["deadline", "form", "rsvp", "reply", "other", "none"],
};

function compareGroups(by: GroupBy): (a: ViewGroup, b: ViewGroup) => number {
  const order = GROUP_ORDER[by];
  if (by === "dueDate") {
    // Chronological; "undated" bucket last.
    return (a, b) => dueGroupRank(a.key) - dueGroupRank(b.key);
  }
  if (order) {
    return (a, b) => idx(order, a.key) - idx(order, b.key);
  }
  return () => 0;
}

function dueGroupRank(key: string): number {
  if (key === "undated") return Number.POSITIVE_INFINITY;
  const t = Date.parse(key);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

function idx(order: string[], key: string): number {
  const i = order.indexOf(key);
  return i === -1 ? order.length : i;
}
