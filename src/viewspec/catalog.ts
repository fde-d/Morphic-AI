import type {
  FieldDef,
  ObjectTypeDef,
  VendorManifest,
} from "../manifest/schema.js";

// ============================================================================
// The field catalog — what the planner is allowed to filter/group/sort on,
// resolved FROM the loaded vendor manifest instead of hardcoded in types.ts
// (fde-engine.md E5). The manifest's `fieldCatalog` (Tier 2) names query axes in
// the engine's NEUTRAL vocabulary (`label`, `band`, `dueDate`, `createdAt`,
// `confidence`, …) plus declared vendor fields; this module turns that
// declaration into the concrete filter/group/sort vocabulary the ViewSpec schema
// validates against, together with the ENUM VALUES each categorical axis admits
// (drawn from the manifest's taxonomy labels + enum-field `values`).
//
// The seam this closes: today viewspec/types.ts bakes in z.enum([...]) lists
// naming spine email fields (ActionClass, GroupBy, SortField). Those move here,
// derived per manifest, so a second connector's planner learns its axes from ITS
// manifest — no viewspec edit (proof-bar decision 4). For the Gmail manifest the
// derived catalog is at least as strict as the old enums (constraint 3): every
// value the old z.enum admitted is admitted here, and nothing more.
//
// zod stays the trust boundary: catalog.ts only computes the ALLOWED sets;
// types.ts#viewSpecSchemaFor turns them into z.enum()s so an out-of-catalog spec
// still throws at parse time exactly as before.
//
// Layering note: `classes`, the group/sort axes, and `dueDate`/`createdAt`
// availability are MANIFEST-driven (they name what the connector actually
// exposes). `actionTypes`, `importance`, and `bands` are ENGINE-level enrichment
// concepts common to every connector, so their value sets are engine constants,
// sourced from the manifest only when it declares an enum field for them. This
// keeps the Gmail catalog byte-identical to the old hardcoded enums while making
// the class set — the headline "learn the taxonomy from the manifest" win —
// genuinely manifest-derived.
// ============================================================================

// The concrete axes a ViewSpec can group on, in the vocabulary apply.ts speaks.
// "none" is always available (a single group); the rest are gated by the
// manifest's `fieldCatalog.groupable`.
export type GroupAxis =
  | "actionClass"
  | "actionType"
  | "senderImportance"
  | "band"
  | "dueDate";

// The concrete axes a ViewSpec can sort on.
export type SortAxis = "dueDate" | "receivedAt" | "confidence" | "sender";

// The resolved catalog the ViewSpec schema is built against.
export interface FieldCatalog {
  // Enum values allowed on filter.classes — the manifest's taxonomy labels.
  classes: readonly string[];
  // Enum values allowed on filter.actionTypes (excluding the null "no type").
  actionTypes: readonly string[];
  // Enum values allowed on filter.importance.
  importance: readonly string[];
  // Enum values allowed on filter.bands.
  bands: readonly string[];
  // Group axes the manifest permits, always including "none".
  groupBy: readonly ("none" | GroupAxis)[];
  // Sort axes the manifest permits.
  sortFields: readonly SortAxis[];
}

// How a manifest NEUTRAL axis (or declared vendor field) maps onto the viewspec
// group/sort vocabulary. One neutral axis can light up several concrete axes:
// "dueDate" enables the dueDate group + the dueDate sort; "label" enables class
// grouping. This table is the only place the neutral↔viewspec translation lives,
// so a new axis is a one-line addition.
interface AxisMapping {
  groupAxis?: GroupAxis;
  sortAxis?: SortAxis;
}

// The neutral-axis → viewspec-axis map. Gmail's manifest names label/band/
// dueDate/createdAt/confidence; each resolves here. A manifest may also list a
// declared vendor field name (e.g. "senderImportance") directly — those are
// looked up in the same table so a richer field catalog still works.
const AXIS_MAP: Record<string, AxisMapping> = {
  // Enrichment verdict — actionClass on Gmail. Grouping = boards by class.
  label: { groupAxis: "actionClass" },
  actionClass: { groupAxis: "actionClass" },
  // Finer action kind (deadline/form/rsvp/…).
  actionType: { groupAxis: "actionType" },
  // Sender relationship tier.
  senderImportance: { groupAxis: "senderImportance" },
  importance: { groupAxis: "senderImportance" },
  // Confidence band (high/medium/low).
  band: { groupAxis: "band" },
  // The numeric confidence score — a sort axis only.
  confidence: { sortAxis: "confidence" },
  // Due date drives both the calendar grouping and the "soonest first" sort.
  dueDate: { groupAxis: "dueDate", sortAxis: "dueDate" },
  // When the item entered the spine — the "newest first" sort. Gmail maps
  // internalDate → createdAt in its manifest; apply.ts sorts on receivedAt.
  createdAt: { sortAxis: "receivedAt" },
  receivedAt: { sortAxis: "receivedAt" },
  // Sender name — a string sort axis. Gmail exposes it via the `party`-mapped
  // `from` field; a manifest can name either "sender" or "party".
  sender: { sortAxis: "sender" },
  party: { sortAxis: "sender" },
};

// Engine-level enrichment value sets. Confidence bands are computed by the
// engine (not a vendor field), so they are fixed. actionType/importance are
// enrichment facets every connector shares; a manifest MAY override them by
// declaring an enum field of that name, else the engine defaults apply — which
// is what keeps the Gmail catalog identical to the old hardcoded enums.
const ENGINE_BANDS = ["high", "medium", "low"] as const;
const ENGINE_ACTION_TYPES = ["reply", "deadline", "form", "rsvp", "other"] as const;
const ENGINE_IMPORTANCE = ["high", "normal", "low"] as const;

// Look up a declared enum field's values by (any) name, across all object types.
// Returns null when no such enum field is declared.
function enumValuesFor(
  objectTypes: readonly ObjectTypeDef[],
  ...names: string[]
): readonly string[] | null {
  const wanted = new Set(names);
  for (const obj of objectTypes) {
    for (const f of obj.fields as FieldDef[]) {
      if (wanted.has(f.name) && f.kind === "enum" && f.values) return f.values;
    }
  }
  return null;
}

// Derive the planner's field catalog from a loaded manifest. A manifest without
// a `fieldCatalog` (Tier < 2) yields a catalog with only the default group
// ("none") and no sort axes — the planner can then build nothing but the default
// view, which is exactly the fallback guarantee (decision 4).
export function fieldCatalogFromManifest(manifest: VendorManifest): FieldCatalog {
  const fc = manifest.fieldCatalog;

  const classes = manifest.taxonomy ? manifest.taxonomy.labels.map((l) => l.name) : [];
  const actionTypes =
    enumValuesFor(manifest.objectTypes, "actionType") ?? ENGINE_ACTION_TYPES;
  const importance =
    enumValuesFor(manifest.objectTypes, "senderImportance", "importance") ??
    ENGINE_IMPORTANCE;

  const groupBy: ("none" | GroupAxis)[] = ["none"];
  const sortFields: SortAxis[] = [];

  if (fc) {
    for (const axis of fc.groupable) {
      const g = AXIS_MAP[axis]?.groupAxis;
      if (!g) throw unsupportedAxis("groupable", axis);
      if (!groupBy.includes(g)) groupBy.push(g);
    }
    for (const axis of fc.sortable) {
      const s = AXIS_MAP[axis]?.sortAxis;
      if (!s) throw unsupportedAxis("sortable", axis);
      if (!sortFields.includes(s)) sortFields.push(s);
    }
  }

  return {
    classes,
    actionTypes,
    importance,
    bands: [...ENGINE_BANDS],
    groupBy,
    sortFields,
  };
}

function unsupportedAxis(kind: "groupable" | "sortable", axis: string): Error {
  return new Error(
    `fieldCatalog.${kind} axis "${axis}" is not supported by the ViewSpec catalog`,
  );
}
