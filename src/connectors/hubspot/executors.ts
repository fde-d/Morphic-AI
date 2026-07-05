import type { ActionDef } from "../../manifest/schema.js";
import type { ActionRegistry } from "../../actions/registry.js";
import type { HubSpotWriter } from "./write-port.js";

// ============================================================================
// HubSpot's write actions registered through the engine registry (E4). Same
// contract Gmail uses — the connector supplies executors keyed by executorRef;
// the engine owns lookup, safety gating, and param validation. Unlike Gmail
// these operate on ids the planner/UI pass as params (dealId, contactId), not
// on an existing spine item, so they ignore invocation.itemId.
//
// HUBSPOT_WRITE_ACTIONS is the manifest slice these implement. It lives here as
// the single source until the bundled hubspot manifest bumps to Tier 3 (blocked
// on HubSpot taxonomy + fieldCatalog, E3/E5); manifest-binding.ts already lists
// these executorRefs so the JSON↔code seam (M300) is satisfiable the moment it
// does.
// ============================================================================

export const HUBSPOT_DEAL_STAGE_VALUES = [
  "appointmentscheduled",
  "qualifiedtobuy",
  "presentationscheduled",
  "decisionmakerboughtin",
  "contractsent",
  "closedwon",
  "closedlost",
] as const;

export const HUBSPOT_WRITE_ACTIONS: ActionDef[] = [
  {
    name: "create-task",
    safety: "safe-write",
    target: "tasks",
    executorRef: "hubspot.create-task",
    params: [
      { name: "subject", type: "string", required: true },
      { name: "body", type: "string", required: false },
      { name: "dueDate", type: "date", required: false },
      { name: "contactId", type: "id", required: false },
    ],
  },
  {
    name: "add-note",
    safety: "safe-write",
    target: "deals",
    executorRef: "hubspot.add-note",
    params: [
      { name: "dealId", type: "id", required: true },
      { name: "body", type: "string", required: true },
    ],
  },
  {
    name: "update-deal-stage",
    safety: "safe-write",
    target: "deals",
    executorRef: "hubspot.update-deal-stage",
    params: [
      { name: "dealId", type: "id", required: true },
      { name: "stage", type: "enum", required: true, values: [...HUBSPOT_DEAL_STAGE_VALUES] },
    ],
  },
];

// The executorRefs HUBSPOT_WRITE_ACTIONS names — the code side of the seam.
export const HUBSPOT_EXECUTOR_REFS = HUBSPOT_WRITE_ACTIONS.map((a) => a.executorRef);

export function registerHubSpotActions(reg: ActionRegistry, writer: HubSpotWriter): ActionRegistry {
  return reg
    .register("hubspot.create-task", async ({ params, now }) => {
      const r = await writer.createTask({
        subject: params.subject as string,
        body: params.body as string | undefined,
        dueDate: (params.dueDate as string | undefined) ?? now.toISOString(),
        associatedContactId: params.contactId as string | undefined,
      });
      return { taskId: r.id };
    })
    .register("hubspot.add-note", async ({ params, now }) => {
      const r = await writer.addNote({
        dealId: params.dealId as string,
        body: params.body as string,
        at: now.toISOString(),
      });
      return { noteId: r.id };
    })
    .register("hubspot.update-deal-stage", async ({ params }) => {
      const r = await writer.updateDealStage({
        dealId: params.dealId as string,
        stage: params.stage as string,
      });
      return { dealId: r.id, stage: params.stage };
    });
}
