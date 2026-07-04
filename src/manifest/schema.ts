import { z } from "zod";

// ============================================================================
// The vendor manifest — the single owned contract a connector registers with
// the engine core (fde-engine.md, task E-M). One connector = one manifest.
//
// This file is the WHOLE contract, defined up front on purpose: E2–E5 fill it
// in rather than each inventing its own slice (DX review 2026-07-02). A manifest
// declares a `tier` (0–3) saying how far the connector implements the contract;
// a read-only connector is Tier 0 and populates only the read sections.
//
//   Tier 0  read     objectTypes + fields + auth + limits + associations
//   Tier 1  enrich   + taxonomy (labels, rules-before-LLM, prompt)
//   Tier 2  plan     + fieldCatalog (planner filter/group/sort axes)
//   Tier 3  act      + actions (safe-write registry)
//
// zod is the trust boundary (same role it plays in viewspec/spine): a malformed
// manifest throws at load time with a teaching error, never at pull time. The
// cross-reference checks that zod cannot express (a rule naming an undeclared
// field, an action targeting an undeclared object) live in integrity.ts.
// ============================================================================

// How far a connector implements the contract. Read-only = Tier 0 (fde-engine).
export const ManifestTier = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);
export type ManifestTier = z.infer<typeof ManifestTier>;

// ---------------------------------------------------------------------------
// Tier 0 — objects, fields, auth, limits, associations (the read path).
// ---------------------------------------------------------------------------

// The shape of a vendor property. Bounds what the planner may do with it (E5)
// and how E2 coerces it into the neutral Item. `enum` carries its allowed
// values so the planner can offer them without a live API call.
export const FieldKind = z.enum(["string", "number", "date", "enum", "bool", "id"]);
export type FieldKind = z.infer<typeof FieldKind>;

// Which neutral ConnectorItem slot a vendor field feeds. Lets E2 build Item
// from config instead of the per-vendor switch in connectors/hubspot/map.ts.
// null / omitted => the field lives in payload only.
export const NeutralSlot = z.enum([
  "title",
  "status",
  "dueDate",
  "createdAt",
  "updatedAt",
  "party",
]);
export type NeutralSlot = z.infer<typeof NeutralSlot>;

// One vendor property requested per object type. `name` is the raw vendor key
// (e.g. "dealstage", "hs_task_status") — spike finding 6: CRM v3 returns nothing
// useful unless you name properties, so this list doubles as the fetch manifest.
export const FieldDef = z.object({
  name: z.string().min(1),
  kind: FieldKind,
  // enum kind only: allowed vendor values (dealstage values, task statuses).
  values: z.array(z.string()).nonempty().optional(),
  mapsTo: NeutralSlot.nullable().optional(),
});
export type FieldDef = z.infer<typeof FieldDef>;

// A vendor object type: Gmail "message", HubSpot contacts/deals/tasks/...
export const ObjectTypeDef = z.object({
  name: z.string().min(1),
  fields: z.array(FieldDef).nonempty(),
  // Property carrying last-modified for incremental pulls. Spike finding 4:
  // this differs per object type (`lastmodifieddate` on HubSpot contacts,
  // `hs_lastmodifieddate` elsewhere), so it is per-object, not per-vendor.
  lastModifiedProp: z.string().min(1),
});
export type ObjectTypeDef = z.infer<typeof ObjectTypeDef>;

export const AuthStrategy = z.enum(["oauth2", "private-app-token", "api-key"]);
export type AuthStrategy = z.infer<typeof AuthStrategy>;

export const AuthDef = z.object({
  strategy: AuthStrategy,
  scopes: z.array(z.string()).default([]),
  // oauth2 only; integrity.ts teaches that these are required when strategy
  // is oauth2 and meaningless otherwise.
  authUrl: z.string().url().optional(),
  tokenUrl: z.string().url().optional(),
});
export type AuthDef = z.infer<typeof AuthDef>;

// Rate-limit budget → drives the engine backoff (spike finding 5). HubSpot
// private apps: 190 requests / 10s. Gmail: per-user quota units.
export const LimitsDef = z.object({
  maxRequests: z.number().int().positive(),
  windowMs: z.number().int().positive(),
  retryableStatuses: z
    .array(z.number().int())
    .default([429, 500, 502, 503, 504]),
});
export type LimitsDef = z.infer<typeof LimitsDef>;

// A declared join between two object types. Spike finding 9: parties are
// hydrated in batch from associations, and WHICH association fills parties is
// vendor knowledge, not engine knowledge — so the manifest declares it.
export const AssociationDef = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  // true => the engine batch-hydrates this join into ConnectorItem.parties.
  fillsParties: z.boolean().default(false),
});
export type AssociationDef = z.infer<typeof AssociationDef>;

// ---------------------------------------------------------------------------
// Tier 1 — taxonomy (the enrichment layer, E3).
// ---------------------------------------------------------------------------

export const TaxonomyLabel = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
});
export type TaxonomyLabel = z.infer<typeof TaxonomyLabel>;

export const RuleOp = z.enum([
  "equals",
  "notEquals",
  "before",
  "after",
  "isEmpty",
  "isNotEmpty",
]);
export type RuleOp = z.infer<typeof RuleOp>;

// The rules-before-LLM slot (spike finding 3): a label computable from vendor
// status + dates with NO model call. HubSpot's stalled_deal / overdue_task are
// mostly this; Gmail's taxonomy is pure-LLM and ships zero rules. Keeping the
// slot in the contract is what let the spike narrow E3.
export const EnrichRule = z.object({
  label: z.string().min(1), // must resolve to a declared taxonomy label
  when: z.object({
    field: z.string().min(1), // must resolve to a declared object field
    op: RuleOp,
    // present for value ops (equals/before/…), absent for isEmpty/isNotEmpty.
    value: z.string().optional(),
  }),
});
export type EnrichRule = z.infer<typeof EnrichRule>;

export const TaxonomyDef = z.object({
  labels: z.array(TaxonomyLabel).nonempty(),
  rules: z.array(EnrichRule).default([]),
  // LLM pass template; {{placeholders}} are resolved by E3 against Item fields.
  promptTemplate: z.string().min(1),
});
export type TaxonomyDef = z.infer<typeof TaxonomyDef>;

// ---------------------------------------------------------------------------
// Tier 2 — field catalog (the planner, E5).
// ---------------------------------------------------------------------------

// The axes the planner may filter/group/sort on. Each name is either an engine
// neutral axis (see NEUTRAL_QUERY_AXES) or a declared vendor field — integrity.ts
// enforces that seam so the planner can never reference a field that does not
// exist. This replaces the hardcoded enums in viewspec/types.ts.
export const FieldCatalogDef = z.object({
  filterable: z.array(z.string()).default([]),
  groupable: z.array(z.string()).default([]),
  sortable: z.array(z.string()).default([]),
  // Named view rendered on first load / when a spec is invalid (decision 4).
  // Free-form label; the planner owns the spec, the manifest only names it.
  defaultView: z.string().min(1).optional(),
});
export type FieldCatalogDef = z.infer<typeof FieldCatalogDef>;

// Neutral axes every connector exposes, drawn from Item + Classification. A
// field catalog may reference these without declaring them as vendor fields.
export const NEUTRAL_QUERY_AXES = [
  "objectType",
  "title",
  "status",
  "dueDate",
  "createdAt",
  "updatedAt",
  "party", // a resolved party (sender on Gmail)
  "label", // enrichment verdict (actionClass on Gmail)
  "actionType", // finer enrichment kind (reply/deadline/form/rsvp/…)
  "importance", // enrichment party-importance tier (high/normal/low)
  "band", // confidence band
  "confidence",
] as const;

// ---------------------------------------------------------------------------
// Tier 3 — action registry (the write path, E4).
// ---------------------------------------------------------------------------

// Destructive actions do not exist in v1 (fde-engine.md manifest section).
export const SafetyTier = z.enum(["read", "safe-write"]);
export type SafetyTier = z.infer<typeof SafetyTier>;

export const ActionParam = z.object({
  name: z.string().min(1),
  type: z.enum(["string", "number", "enum", "date", "id"]),
  required: z.boolean().default(true),
  values: z.array(z.string()).nonempty().optional(),
});
export type ActionParam = z.infer<typeof ActionParam>;

export const ActionDef = z.object({
  name: z.string().min(1), // create-task, add-note, update-deal-stage, done, ...
  safety: SafetyTier,
  target: z.string().min(1), // object type this action mutates
  params: z.array(ActionParam).default([]),
  // The JSON↔code seam: resolved against a code-side executor registry at load
  // time (integrity.ts checkCodeSeam). A manifest naming an executor that no
  // code implements fails M300 — the manifest can never promise a write the
  // connector cannot perform.
  executorRef: z.string().min(1),
});
export type ActionDef = z.infer<typeof ActionDef>;

// ---------------------------------------------------------------------------
// The whole manifest.
// ---------------------------------------------------------------------------

export const VendorManifest = z.object({
  vendorId: z.string().min(1), // stable key: "gmail", "hubspot"
  displayName: z.string().min(1),
  tier: ManifestTier,
  auth: AuthDef,
  limits: LimitsDef,
  objectTypes: z.array(ObjectTypeDef).nonempty(),
  associations: z.array(AssociationDef).default([]),
  taxonomy: TaxonomyDef.optional(),
  fieldCatalog: FieldCatalogDef.optional(),
  actions: z.array(ActionDef).default([]),
});
export type VendorManifest = z.infer<typeof VendorManifest>;
