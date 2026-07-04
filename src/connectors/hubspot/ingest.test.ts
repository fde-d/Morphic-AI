import { describe, expect, it } from "vitest";
import { HubSpotIngest } from "./ingest.js";
import { HubSpotRateLimitError } from "./errors.js";
import type { HubSpotApi } from "./port.js";
import type { HubSpotObjectType, HubSpotPage, HubSpotRecord } from "./types.js";

function record(id: string, updatedAt: string, properties: Record<string, string | null> = {}, archived = false): HubSpotRecord {
  return { id, properties, createdAt: "2026-07-01T00:00:00.000Z", updatedAt, archived };
}

// Fake port: serves canned pages per object type; records which path was used.
class FakeApi implements HubSpotApi {
  listCalls: string[] = [];
  searchCalls: string[] = [];
  constructor(private readonly pages: Partial<Record<HubSpotObjectType, HubSpotPage[]>>) {}

  async list(objectType: HubSpotObjectType, _props: string[], after?: string): Promise<HubSpotPage> {
    this.listCalls.push(objectType);
    return this.page(objectType, after);
  }

  async searchModifiedSince(objectType: HubSpotObjectType, _props: string[], _since: number, after?: string): Promise<HubSpotPage> {
    this.searchCalls.push(objectType);
    return this.page(objectType, after);
  }

  private page(objectType: HubSpotObjectType, after?: string): HubSpotPage {
    const pages = this.pages[objectType] ?? [{ records: [] }];
    return pages[after ? Number(after) : 0] ?? { records: [] };
  }
}

describe("HubSpotIngest.pull", () => {
  it("walks all pages of a full pull and returns the newest updatedAt as cursor", async () => {
    const api = new FakeApi({
      deals: [
        { records: [record("1", "2026-07-01T10:00:00.000Z")], nextAfter: "1" },
        { records: [record("2", "2026-07-03T10:00:00.000Z")] },
      ],
    });
    const batch = await new HubSpotIngest(api, { types: ["deals"] }).pull();
    expect(batch.items.map((i) => i.id)).toEqual(["hubspot:deals:1", "hubspot:deals:2"]);
    expect(batch.cursor).toBe("2026-07-03T10:00:00.000Z");
    expect(api.listCalls).toEqual(["deals", "deals"]);
    expect(api.searchCalls).toEqual([]);
  });

  it("uses the search path when a cursor is passed", async () => {
    const api = new FakeApi({ deals: [{ records: [record("3", "2026-07-04T00:00:00.000Z")] }] });
    const batch = await new HubSpotIngest(api, { types: ["deals"] }).pull("2026-07-03T10:00:00.000Z");
    expect(api.searchCalls).toEqual(["deals"]);
    expect(api.listCalls).toEqual([]);
    expect(batch.cursor).toBe("2026-07-04T00:00:00.000Z");
  });

  it("keeps the old cursor when an incremental pull returns nothing", async () => {
    const api = new FakeApi({ deals: [{ records: [] }] });
    const batch = await new HubSpotIngest(api, { types: ["deals"] }).pull("2026-07-03T10:00:00.000Z");
    expect(batch.items).toEqual([]);
    expect(batch.cursor).toBe("2026-07-03T10:00:00.000Z");
  });

  it("skips archived records", async () => {
    const api = new FakeApi({ deals: [{ records: [record("1", "2026-07-01T00:00:00.000Z", {}, true)] }] });
    const batch = await new HubSpotIngest(api, { types: ["deals"] }).pull();
    expect(batch.items).toEqual([]);
  });

  it("retries rate-limited calls instead of failing the pull", async () => {
    let attempts = 0;
    const api: HubSpotApi = {
      async list() {
        attempts += 1;
        if (attempts === 1) throw new HubSpotRateLimitError("429", 1);
        return { records: [record("1", "2026-07-01T00:00:00.000Z")] };
      },
      async searchModifiedSince() {
        throw new Error("unexpected");
      },
    };
    const batch = await new HubSpotIngest(api, {
      types: ["deals"],
      retry: { sleep: async () => {}, random: () => 0.5 },
    }).pull();
    expect(attempts).toBe(2);
    expect(batch.items).toHaveLength(1);
  });
});
