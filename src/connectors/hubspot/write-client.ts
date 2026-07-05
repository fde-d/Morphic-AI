import { HubSpotAuthError, HubSpotRateLimitError } from "./errors.js";
import type { AddNoteInput, CreateTaskInput, HubSpotWriter, UpdateDealStageInput } from "./write-port.js";

// ============================================================================
// Real HubSpotWriter: thin fetch adapter over CRM v3 writes (E4). Auth + error
// mapping mirror the read client (client.ts); only the verbs differ (POST to
// create tasks/notes, PATCH to update a deal). Spike scope: single-tenant
// private-app token. Association type ids are HubSpot's default-defined ids
// (task→contact 204, note→deal 214).
//
// NOTE: written to the documented CRM v3 shape but not yet verified against a
// live account (fde-engine.md E4 = "real client, fake-tested"). The executors
// exercise this only through MockHubSpotWriter until write scopes are wired.
// ============================================================================

const BASE = "https://api.hubapi.com";
const TASK_TO_CONTACT = 204;
const NOTE_TO_DEAL = 214;

type FetchLike = typeof fetch;

export class HubSpotWriteClient implements HubSpotWriter {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async createTask(input: CreateTaskInput): Promise<{ id: string }> {
    const body = await this.request("POST", "/crm/v3/objects/tasks", {
      properties: {
        hs_task_subject: input.subject,
        ...(input.body ? { hs_task_body: input.body } : {}),
        hs_timestamp: input.dueDate ?? new Date().toISOString(),
        hs_task_status: "NOT_STARTED",
      },
      ...(input.associatedContactId
        ? {
            associations: [
              {
                to: { id: input.associatedContactId },
                types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: TASK_TO_CONTACT }],
              },
            ],
          }
        : {}),
    });
    return { id: idOf(body) };
  }

  async addNote(input: AddNoteInput): Promise<{ id: string }> {
    const body = await this.request("POST", "/crm/v3/objects/notes", {
      properties: {
        hs_note_body: input.body,
        hs_timestamp: input.at ?? new Date().toISOString(),
      },
      associations: [
        {
          to: { id: input.dealId },
          types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: NOTE_TO_DEAL }],
        },
      ],
    });
    return { id: idOf(body) };
  }

  async updateDealStage(input: UpdateDealStageInput): Promise<{ id: string }> {
    // Encode the id: it reaches this path from an action param, so a value like
    // "123/associations/x" would otherwise path-traverse to a different endpoint.
    const body = await this.request("PATCH", `/crm/v3/objects/deals/${encodeURIComponent(input.dealId)}`, {
      properties: { dealstage: input.stage },
    });
    return { id: idOf(body) };
  }

  // Mirrors client.ts#request — same auth header + status→error mapping. Kept
  // separate so the read client's tests are untouched; extract to a shared
  // helper if a third HubSpot call site appears.
  private async request(method: string, path: string, json: unknown): Promise<unknown> {
    const res = await this.fetchImpl(`${BASE}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(json),
    });
    if (res.status === 401 || res.status === 403) {
      throw new HubSpotAuthError(`HubSpot auth failed (${res.status}) for ${path}`);
    }
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = res.headers.get("retry-after");
      const retryAfterMs = retryAfter ? Number(retryAfter) * 1000 : undefined;
      throw new HubSpotRateLimitError(
        `HubSpot ${res.status} for ${path}`,
        Number.isFinite(retryAfterMs) ? retryAfterMs : undefined,
      );
    }
    if (!res.ok) {
      throw new Error(`HubSpot ${res.status} for ${path}: ${await res.text()}`);
    }
    return res.json();
  }
}

function idOf(body: unknown): string {
  return String((body as { id?: unknown }).id ?? "");
}
