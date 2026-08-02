import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadManifest, stripDocKeys, validateManifest } from "./load.js";
import { ManifestValidationError } from "./errors.js";
import { hubspotCodeBinding } from "../connectors/hubspot/manifest-binding.js";

const examples = join(dirname(fileURLToPath(import.meta.url)), "examples");
const read = (name: string) => readFileSync(join(examples, name), "utf8");

// Collect the codes off a thrown ManifestValidationError, for order-free asserts.
function codesFrom(fn: () => unknown): string[] {
  try {
    fn();
  } catch (e) {
    if (e instanceof ManifestValidationError) return e.errors.map((x) => x.code);
    throw e;
  }
  throw new Error("expected ManifestValidationError, none thrown");
}

describe("example manifests", () => {
  it("Gmail (config #1) validates as a Tier 3 manifest", () => {
    const m = loadManifest(read("gmail.manifest.json"));
    expect(m.vendorId).toBe("gmail");
    expect(m.tier).toBe(3);
    expect(m.actions.map((a) => a.name)).toEqual(["done", "archive", "snooze"]);
  });

  it("HubSpot (config #2) validates as Tier 2 with its code seam", () => {
    const m = loadManifest(read("hubspot.manifest.json"), { codeBinding: hubspotCodeBinding() });
    expect(m.vendorId).toBe("hubspot");
    expect(m.tier).toBe(2);
    expect(m.auth.strategy).toBe("composio");
    // The seam guard: manifest fields match connectors/hubspot/types.ts.
    expect(m.objectTypes.map((o) => o.name)).toEqual([
      "contacts",
      "companies",
      "deals",
      "tasks",
      "tickets",
    ]);
    expect(m.associations.filter((a) => a.fillsParties)).toHaveLength(3);
    expect(m.taxonomy?.labels.map((l) => l.name)).toEqual([
      "stalled_deal",
      "overdue_task",
      "unanswered_ticket",
      "fyi",
    ]);
    expect(m.fieldCatalog?.defaultView).toBe("HubSpot judgment queue");
  });
});

describe("stripDocKeys", () => {
  it("removes $comment keys at every depth but keeps real data", () => {
    const cleaned = stripDocKeys({
      $comment: "top",
      vendorId: "x",
      nested: { $comment: "n", keep: 1 },
      list: [{ $comment: "a", v: 2 }],
    });
    expect(cleaned).toEqual({ vendorId: "x", nested: { keep: 1 }, list: [{ v: 2 }] });
  });
});

describe("loadManifest failures", () => {
  it("M001 on non-JSON input", () => {
    expect(codesFrom(() => loadManifest("{not json"))).toEqual(["M001"]);
  });

  it("M002 on a schema violation (missing required field)", () => {
    const codes = codesFrom(() => validateManifest({ displayName: "X" }));
    expect(codes.every((c) => c === "M002")).toBe(true);
    expect(codes.length).toBeGreaterThan(0);
  });

  it("aggregates every problem instead of failing on the first", () => {
    // Two independent breakages: undeclared association target + tier-gate miss.
    const codes = codesFrom(() =>
      validateManifest({
        vendorId: "v",
        displayName: "V",
        tier: 1, // promises taxonomy → M400
        auth: { strategy: "composio" },
        limits: { maxRequests: 1, windowMs: 1 },
        objectTypes: [{ name: "o", lastModifiedProp: "m", fields: [{ name: "m", kind: "date" }] }],
        associations: [{ from: "o", to: "ghost" }], // M100
      }),
    );
    expect(codes).toContain("M100");
    expect(codes).toContain("M400");
  });
});
