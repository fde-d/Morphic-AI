import { z } from "zod";
import { ActionClass, ActionType, ConfidenceBand, SenderImportance } from "../spine/types.js";

// ============================================================================
// The view-spec — the fixed JSON schema the malleable inbox is built on
// (design doc, Approach A). A natural-language instruction maps to ONE of these
// objects; the app renders it with pre-built, trusted components. The agent
// picks layout + filter + group + sort over the typed spine — it never emits
// code. This bounded schema is what makes "every inbox looks different" safe.
//
// zod is the trust boundary: a malformed or out-of-range spec (from the LLM or
// anywhere) throws at parse time instead of rendering a broken view.
// ============================================================================

// How the surviving emails are laid out. All four render the SAME view model
// (see apply.ts) — the layout is a hint to the UI component, not a data change.
export const ViewLayout = z.enum(["list", "board", "calendar", "table"]);
export type ViewLayout = z.infer<typeof ViewLayout>;

// What to filter the spine down to. Every field is optional; an omitted field
// means "no constraint on this axis". An empty spec => the whole spine.
export const ViewFilter = z.object({
  // Keep only these action classes. Omit => all classes.
  classes: z.array(ActionClass).nonempty().optional(),
  // Keep only these action types (deadline/form/rsvp/...). null matches emails
  // with no specific type. Omit => all types.
  actionTypes: z.array(ActionType).nonempty().optional(),
  // Keep only these sender-importance tiers.
  importance: z.array(SenderImportance).nonempty().optional(),
  // Keep only these confidence bands.
  bands: z.array(ConfidenceBand).nonempty().optional(),
  // true => only emails with a dueDate; false => only emails without one.
  hasDueDate: z.boolean().optional(),
  // Keep only emails due within N days of "now" (inclusive). Undated emails are
  // excluded when this is set. Evaluated against a caller-supplied clock.
  dueWithinDays: z.number().int().min(0).max(365).optional(),
});
export type ViewFilter = z.infer<typeof ViewFilter>;

// The axis emails are grouped on. "none" => a single group. Grouping is what
// turns a flat list into a board (columns) or a calendar (day buckets).
export const GroupBy = z.enum([
  "none",
  "actionClass",
  "actionType",
  "senderImportance",
  "band",
  "dueDate",
]);
export type GroupBy = z.infer<typeof GroupBy>;

export const SortField = z.enum(["dueDate", "receivedAt", "confidence", "sender"]);
export type SortField = z.infer<typeof SortField>;

export const SortSpec = z.object({
  field: SortField,
  direction: z.enum(["asc", "desc"]),
});
export type SortSpec = z.infer<typeof SortSpec>;

export const ViewSpec = z.object({
  // Short human label for the view (shown to the user so they can see the agent
  // understood them). e.g. "Deadlines this week".
  title: z.string().min(1).max(80),
  layout: ViewLayout,
  filter: ViewFilter,
  groupBy: GroupBy,
  sort: SortSpec,
});
export type ViewSpec = z.infer<typeof ViewSpec>;

// The default view = the action queue (design: default screen). Reproduces
// state.ts#buildInbox's queue ordering as a spec, so the queue and any custom
// view flow through the exact same apply() path. This is the fallback whenever
// the agent can't build the requested view — never a blank screen (decision 4).
export const DEFAULT_VIEW_SPEC: ViewSpec = {
  title: "Action queue",
  layout: "list",
  filter: { classes: ["needs_reply", "needs_action"] },
  groupBy: "none",
  sort: { field: "dueDate", direction: "asc" },
};
