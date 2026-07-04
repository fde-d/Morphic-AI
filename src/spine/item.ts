import { z } from "zod";

// ============================================================================
// The vendor-neutral Item — the spine's payload-free primitive (fde-engine.md
// task E2). Every connector's objects, once pulled, become an `Item`: a Gmail
// message, a HubSpot deal, a Zendesk ticket all share this shape. Per-vendor
// specifics live in a typed `payload`, so the spine, planner, and renderer can
// stand on the neutral slots without knowing the vendor.
//
// The slot names are the SAME vocabulary the vendor manifest uses to describe a
// vendor's objects (src/manifest/schema.ts): `NeutralSlot` in the manifest
// (title/status/dueDate/createdAt/updatedAt/party) is exactly the set a
// FieldDef.mapsTo can target, and `NEUTRAL_QUERY_AXES` (objectType/title/status/
// dueDate/createdAt/updatedAt/…) is what the planner may filter/group/sort on.
// E2 (this file) and E-M (the manifest) therefore agree on the field catalog by
// construction: a manifest describes how a vendor's raw fields feed these slots,
// and an Item is what comes out the other side.
//
// zod stays the trust boundary here, mirroring src/spine/types.ts and the
// manifest: an Item that crosses a persistence or transport boundary is parsed,
// so a malformed record throws at the edge, never deep in a view.
// ============================================================================

// A person or organization attached to an item. Email has exactly one (`from`);
// CRM objects have 0..n. This 0..n cardinality is the field that forced E2 —
// EmailMeta's single sender could not describe a deal with two contacts.
export const Party = z.object({
  name: z.string(),
  email: z.string().optional(),
});
export type Party = z.infer<typeof Party>;

// The neutral slots every connector fills, drawn from the manifest's NeutralSlot
// + the identity/link fields the engine always needs. `objectType` is the
// vendor's own object name ("message", "deals", "tasks") — the same string the
// manifest declares in objectTypes[].name.
//
// Generic over the payload so a consumer that knows the vendor gets a typed
// payload (Item<GmailPayload>), while vendor-agnostic code takes Item<unknown>
// / the default and only touches the neutral slots.
export interface Item<TPayload = Record<string, unknown>> {
  // Globally unique across vendors, vendor-prefixed: "gmail:msg-1",
  // "hubspot:deals:123". Dedupe key in the spine store.
  id: string;
  // Stable vendor key — matches VendorManifest.vendorId ("gmail", "hubspot").
  vendorId: string;
  // Vendor's object-type name — matches an objectTypes[].name in the manifest.
  objectType: string;
  // Human one-liner: email subject, deal name, task subject.
  title: string;
  // People/orgs on the item (0..n). See Party.
  parties: Party[];
  createdAt: string; // ISO — email receivedAt, record createdAt
  updatedAt: string; // ISO
  // Deadline where the object has one (task due, deal close date). Absent
  // otherwise; distinct from an enrichment-derived dueDate (Classification).
  dueDate?: string; // ISO
  // Vendor-side state (dealstage, task status). Gmail has none natively — its
  // actionable "state" is model-derived and lives in Classification, not here.
  status?: string;
  // Deep link into the vendor UI / a stable reference back to the source object.
  sourceRef: string;
  // Everything the neutral slots don't cover, typed per vendor. For Gmail this
  // is GmailPayload (threadId, snippet, labels); for HubSpot the raw property
  // bag. Never contains a full email body — the spine's no-body invariant holds.
  payload: TPayload;
}

// The zod schema for the neutral Item. Payload is validated by a per-vendor
// schema passed in, defaulting to an open record — the neutral slots are the
// contract, the payload shape is the vendor's business.
export function itemSchema<S extends z.ZodTypeAny>(
  payload: S,
): z.ZodType<Item<z.infer<S>>> {
  return z.object({
    id: z.string().min(1),
    vendorId: z.string().min(1),
    objectType: z.string().min(1),
    title: z.string(),
    parties: z.array(Party),
    createdAt: z.string(),
    updatedAt: z.string(),
    dueDate: z.string().optional(),
    status: z.string().optional(),
    sourceRef: z.string(),
    payload,
  }) as unknown as z.ZodType<Item<z.infer<S>>>;
}

// Default schema: neutral slots validated, payload left open. Vendor-agnostic
// code (spine store, planner) uses this; a connector that wants its payload
// validated calls itemSchema(vendorPayloadSchema).
export const Item = itemSchema(z.record(z.unknown()));
