// ============================================================================
// HubSpot connector types — spike E1.
//
// Two layers on purpose:
//   1. HubSpotRecord — the raw CRM v3 shape (id + string properties bag).
//   2. ConnectorItem — the vendor-neutral shape the dashboard renders. This is
//      the E1 deliverable: a concrete draft of the `Item` that E2 extracts
//      (design.md E2: id, vendorId, objectType, title, parties, timestamps,
//      dueDate?, sourceRef + typed per-vendor payload).
// ============================================================================

export const HUBSPOT_OBJECT_TYPES = ["contacts", "companies", "deals", "tasks", "tickets"] as const;
export type HubSpotObjectType = (typeof HUBSPOT_OBJECT_TYPES)[number];

// Raw CRM v3 record: every property value arrives as string | null.
export interface HubSpotRecord {
  id: string;
  properties: Record<string, string | null>;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  archived: boolean;
}

export interface HubSpotPage {
  records: HubSpotRecord[];
  // CRM v3 paging cursor (`paging.next.after`); undefined on the last page.
  nextAfter?: string;
}

// Properties we request per object type. CRM v3 returns only defaults unless
// asked, so this doubles as the connector's field manifest (E-M input).
export const PROPERTIES: Record<HubSpotObjectType, string[]> = {
  contacts: ["firstname", "lastname", "email", "lifecyclestage", "hs_lead_status"],
  companies: ["name", "domain", "industry", "lifecyclestage"],
  deals: ["dealname", "amount", "dealstage", "pipeline", "closedate", "hubspot_owner_id"],
  tasks: ["hs_task_subject", "hs_task_body", "hs_task_status", "hs_task_priority", "hs_timestamp"],
  tickets: ["subject", "content", "hs_pipeline_stage", "hs_ticket_priority"],
};

// Vendor quirk (spike finding): the last-modified property is
// `lastmodifieddate` on contacts but `hs_lastmodifieddate` everywhere else.
export const LAST_MODIFIED_PROP: Record<HubSpotObjectType, string> = {
  contacts: "lastmodifieddate",
  companies: "hs_lastmodifieddate",
  deals: "hs_lastmodifieddate",
  tasks: "hs_lastmodifieddate",
  tickets: "hs_lastmodifieddate",
};

// ---------------------------------------------------------------------------
// Vendor-neutral item (draft of the E2 `Item`).
// ---------------------------------------------------------------------------

export interface ConnectorItem {
  // Globally unique across vendors: "hubspot:deals:123".
  id: string;
  vendorId: "hubspot";
  objectType: HubSpotObjectType;
  // Human-readable one-liner: deal name, contact name, task subject, ...
  title: string;
  // People/orgs attached. Email-shaped spine has exactly one `from`; CRM
  // objects have 0..n parties — this is the field that forces the E2 change.
  parties: Array<{ name: string; email?: string }>;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  // Only some object types have a deadline (task due, deal close date).
  dueDate?: string; // ISO
  // Vendor-side state (dealstage, task status, ticket stage) — Gmail has no
  // equivalent; the spine's ActionClass is model-derived, this is vendor truth.
  status?: string;
  // Deep link into the vendor UI.
  sourceRef: string;
  // Raw properties for anything the neutral shape doesn't cover.
  payload: Record<string, string | null>;
}
