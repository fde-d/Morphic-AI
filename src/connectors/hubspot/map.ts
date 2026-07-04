import type { ConnectorItem, HubSpotObjectType, HubSpotRecord } from "./types.js";

// Map raw CRM records → vendor-neutral ConnectorItem. This file IS the spike's
// answer to "does HubSpot data fight the email-shaped spine": every branch
// below is a place where EmailMeta's assumptions (one sender, subject+snippet,
// receivedAt) had no direct equivalent.

export function toItem(objectType: HubSpotObjectType, r: HubSpotRecord, portalId?: string): ConnectorItem {
  const p = r.properties;
  const base = {
    id: `hubspot:${objectType}:${r.id}`,
    vendorId: "hubspot" as const,
    objectType,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    sourceRef: sourceUrl(objectType, r.id, portalId),
    payload: p,
  };

  switch (objectType) {
    case "contacts": {
      const name = [p.firstname, p.lastname].filter(Boolean).join(" ") || p.email || `contact ${r.id}`;
      return {
        ...base,
        title: name,
        parties: [{ name, ...(p.email ? { email: p.email } : {}) }],
        status: p.lifecyclestage ?? undefined,
      };
    }
    case "companies":
      return {
        ...base,
        title: p.name || p.domain || `company ${r.id}`,
        parties: p.name ? [{ name: p.name }] : [],
        status: p.lifecyclestage ?? undefined,
      };
    case "deals":
      return {
        ...base,
        title: p.dealname || `deal ${r.id}`,
        parties: [],
        status: p.dealstage ?? undefined,
        dueDate: isoOrUndefined(p.closedate),
      };
    case "tasks":
      return {
        ...base,
        title: p.hs_task_subject || `task ${r.id}`,
        parties: [],
        status: p.hs_task_status ?? undefined,
        // hs_timestamp is the task due date (ISO or epoch-ms depending on API path).
        dueDate: isoOrUndefined(p.hs_timestamp),
      };
    case "tickets":
      return {
        ...base,
        title: p.subject || `ticket ${r.id}`,
        parties: [],
        status: p.hs_pipeline_stage ?? undefined,
      };
  }
}

// HubSpot date properties arrive as ISO strings or epoch-ms strings depending
// on endpoint; normalize both to ISO, drop anything unparseable at the
// boundary (same lesson as the Gmail dueDate TODO in TODOS.md).
export function isoOrUndefined(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const ms = /^\d+$/.test(value) ? Number(value) : Date.parse(value);
  if (!Number.isFinite(ms) || Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
}

// Deep link into the HubSpot UI; falls back to a generic record URL when the
// portal id is unknown (portal id comes from the token's account, passed in
// by the CLI after an account-info call or env var).
function sourceUrl(objectType: HubSpotObjectType, id: string, portalId?: string): string {
  if (!portalId) return `https://app.hubspot.com`;
  const typeNum: Record<HubSpotObjectType, string> = {
    contacts: "0-1",
    companies: "0-2",
    deals: "0-3",
    tickets: "0-5",
    tasks: "0-27",
  };
  return `https://app.hubspot.com/contacts/${portalId}/record/${typeNum[objectType]}/${id}`;
}
