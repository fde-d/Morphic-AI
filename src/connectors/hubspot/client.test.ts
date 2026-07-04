import { describe, expect, it } from "vitest";
import { HubSpotClient } from "./client.js";
import { HubSpotAuthError, HubSpotRateLimitError } from "./errors.js";

function fakeFetch(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const impl = (async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return { impl, calls };
}

describe("HubSpotClient", () => {
  it("parses records and the paging cursor", async () => {
    const { impl } = fakeFetch(200, {
      results: [{ id: "1", properties: { dealname: "D" }, createdAt: "c", updatedAt: "u", archived: false }],
      paging: { next: { after: "cursor-2" } },
    });
    const page = await new HubSpotClient("t", impl).list("deals", ["dealname"]);
    expect(page.records).toHaveLength(1);
    expect(page.records[0]?.properties.dealname).toBe("D");
    expect(page.nextAfter).toBe("cursor-2");
  });

  it("throws HubSpotAuthError on 401/403", async () => {
    const { impl } = fakeFetch(401);
    await expect(new HubSpotClient("bad", impl).list("contacts", [])).rejects.toBeInstanceOf(HubSpotAuthError);
  });

  it("throws HubSpotRateLimitError with retry-after on 429", async () => {
    const { impl } = fakeFetch(429, {}, { "retry-after": "2" });
    const err = await new HubSpotClient("t", impl).list("contacts", []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HubSpotRateLimitError);
    expect((err as HubSpotRateLimitError).retryAfterMs).toBe(2000);
  });

  it("treats 5xx as retryable rate-limit-class errors", async () => {
    const { impl } = fakeFetch(502);
    await expect(new HubSpotClient("t", impl).list("tickets", [])).rejects.toBeInstanceOf(HubSpotRateLimitError);
  });

  it("throws a plain Error with the body text on other non-ok statuses", async () => {
    const { impl } = fakeFetch(400, { message: "bad property" });
    const err = await new HubSpotClient("t", impl).list("deals", []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(HubSpotAuthError);
    expect(err).not.toBeInstanceOf(HubSpotRateLimitError);
    expect((err as Error).message).toContain("400");
    expect((err as Error).message).toContain("bad property");
  });

  it("leaves retryAfterMs undefined when 429 has no usable retry-after header", async () => {
    const bare = await new HubSpotClient("t", fakeFetch(429).impl).list("contacts", []).catch((e: unknown) => e);
    expect((bare as HubSpotRateLimitError).retryAfterMs).toBeUndefined();
    const garbage = await new HubSpotClient("t", fakeFetch(429, {}, { "retry-after": "soon" }).impl)
      .list("contacts", [])
      .catch((e: unknown) => e);
    expect((garbage as HubSpotRateLimitError).retryAfterMs).toBeUndefined();
  });

  it("defaults missing page fields instead of crashing on malformed responses", async () => {
    const empty = await new HubSpotClient("t", fakeFetch(200, {}).impl).list("deals", []);
    expect(empty.records).toEqual([]);
    expect(empty.nextAfter).toBeUndefined();
    const sparse = await new HubSpotClient("t", fakeFetch(200, { results: [{ id: 7 }] }).impl).list("deals", []);
    expect(sparse.records[0]).toEqual({ id: "7", properties: {}, createdAt: "", updatedAt: "", archived: false });
  });

  it("sends the search filter on the vendor's per-type last-modified property", async () => {
    const { impl, calls } = fakeFetch(200, { results: [] });
    const client = new HubSpotClient("t", impl);
    await client.searchModifiedSince("contacts", ["email"], 1000);
    await client.searchModifiedSince("deals", ["dealname"], 1000);
    const contactBody = JSON.parse(String(calls[0]?.init?.body));
    const dealBody = JSON.parse(String(calls[1]?.init?.body));
    expect(contactBody.filterGroups[0].filters[0].propertyName).toBe("lastmodifieddate");
    expect(dealBody.filterGroups[0].filters[0].propertyName).toBe("hs_lastmodifieddate");
  });
});
