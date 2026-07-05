import { describe, expect, it } from "vitest";
import { HubSpotAuthError, HubSpotRateLimitError } from "./errors.js";
import { HubSpotWriteClient } from "./write-client.js";

function fakeFetch(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = (async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return { impl, calls };
}

describe("HubSpotWriteClient", () => {
  it("createTask: POSTs task properties, associates a contact, returns the new id", async () => {
    const { impl, calls } = fakeFetch(201, { id: "t-100" });
    const res = await new HubSpotWriteClient("tok", impl).createTask({
      subject: "Call Acme",
      body: "prep notes",
      dueDate: "2026-08-01T00:00:00Z",
      associatedContactId: "c-1",
    });
    expect(res).toEqual({ id: "t-100" });
    expect(calls[0]?.url).toBe("https://api.hubapi.com/crm/v3/objects/tasks");
    expect(calls[0]?.init?.method).toBe("POST");
    const sent = JSON.parse(String(calls[0]?.init?.body));
    expect(sent.properties).toMatchObject({
      hs_task_subject: "Call Acme",
      hs_task_body: "prep notes",
      hs_timestamp: "2026-08-01T00:00:00Z",
      hs_task_status: "NOT_STARTED",
    });
    expect(sent.associations[0].to.id).toBe("c-1");
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("createTask: omits associations when no contact is given", async () => {
    const { impl, calls } = fakeFetch(201, { id: "t-1" });
    await new HubSpotWriteClient("tok", impl).createTask({ subject: "s", dueDate: "2026-08-01T00:00:00Z" });
    const sent = JSON.parse(String(calls[0]?.init?.body));
    expect(sent.associations).toBeUndefined();
    expect(sent.properties.hs_task_body).toBeUndefined();
  });

  it("addNote: POSTs the note body associated to a deal", async () => {
    const { impl, calls } = fakeFetch(201, { id: "n-5" });
    const res = await new HubSpotWriteClient("tok", impl).addNote({
      dealId: "d-1",
      body: "left voicemail",
      at: "2026-08-01T00:00:00Z",
    });
    expect(res).toEqual({ id: "n-5" });
    expect(calls[0]?.url).toBe("https://api.hubapi.com/crm/v3/objects/notes");
    const sent = JSON.parse(String(calls[0]?.init?.body));
    expect(sent.properties.hs_note_body).toBe("left voicemail");
    expect(sent.associations[0].to.id).toBe("d-1");
  });

  it("updateDealStage: PATCHes the deal's dealstage", async () => {
    const { impl, calls } = fakeFetch(200, { id: "d-2" });
    const res = await new HubSpotWriteClient("tok", impl).updateDealStage({ dealId: "d-2", stage: "closedwon" });
    expect(res).toEqual({ id: "d-2" });
    expect(calls[0]?.url).toBe("https://api.hubapi.com/crm/v3/objects/deals/d-2");
    expect(calls[0]?.init?.method).toBe("PATCH");
    expect(JSON.parse(String(calls[0]?.init?.body)).properties.dealstage).toBe("closedwon");
  });

  it("maps auth + rate-limit statuses to the shared HubSpot errors", async () => {
    await expect(
      new HubSpotWriteClient("bad", fakeFetch(403).impl).updateDealStage({ dealId: "d", stage: "x" }),
    ).rejects.toBeInstanceOf(HubSpotAuthError);

    const err = await new HubSpotWriteClient("t", fakeFetch(429, {}, { "retry-after": "3" }).impl)
      .addNote({ dealId: "d", body: "b" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HubSpotRateLimitError);
    expect((err as HubSpotRateLimitError).retryAfterMs).toBe(3000);
  });

  it("throws a plain Error with body text on other non-ok statuses", async () => {
    const err = await new HubSpotWriteClient("t", fakeFetch(400, { message: "bad stage" }).impl)
      .updateDealStage({ dealId: "d", stage: "nope" })
      .catch((e: unknown) => e);
    expect((err as Error).message).toContain("400");
    expect((err as Error).message).toContain("bad stage");
  });
});
