import { describe, expect, it } from "vitest";
import { VendorManifest } from "./schema.js";
import type { CodeBinding } from "./integrity.js";
import { checkCodeSeam, checkIntegrity } from "./integrity.js";

// A minimal Tier-0 manifest that passes every check; each test mutates one
// thing to trigger exactly one code. Parsed through zod so `.default`s (e.g.
// associations: []) are filled, matching what the loader hands the checks.
function base() {
  return VendorManifest.parse({
    vendorId: "v",
    displayName: "V",
    tier: 0,
    auth: { strategy: "private-app-token" },
    limits: { maxRequests: 10, windowMs: 1000 },
    objectTypes: [
      {
        name: "widget",
        lastModifiedProp: "updated",
        fields: [
          { name: "title", kind: "string", mapsTo: "title" },
          { name: "stage", kind: "string", mapsTo: "status" },
          { name: "updated", kind: "date" },
        ],
      },
    ],
  });
}

const codes = (m: ReturnType<typeof base>) => checkIntegrity(m).map((e) => e.code);

describe("checkIntegrity", () => {
  it("passes a clean Tier-0 manifest", () => {
    expect(checkIntegrity(base())).toEqual([]);
  });

  it("M101 when lastModifiedProp is not a declared field", () => {
    const m = base();
    m.objectTypes[0]!.lastModifiedProp = "missing";
    expect(codes(m)).toContain("M101");
  });

  it("M110 when an enum field omits its values", () => {
    const m = base();
    m.objectTypes[0]!.fields.push({ name: "kind", kind: "enum" });
    expect(codes(m)).toContain("M110");
  });

  it("M120 on a duplicate object type", () => {
    const m = base();
    m.objectTypes.push({ ...m.objectTypes[0]! });
    expect(codes(m)).toContain("M120");
  });

  it("M121 on a duplicate field name", () => {
    const m = base();
    m.objectTypes[0]!.fields.push({ name: "title", kind: "string" });
    expect(codes(m)).toContain("M121");
  });

  it("M122 when oauth2 auth omits its URLs", () => {
    const m = base();
    m.auth = { strategy: "oauth2", scopes: [] };
    expect(codes(m)).toContain("M122");
  });

  it("M100 when an association targets an undeclared object", () => {
    const m = base();
    m.associations.push({ from: "widget", to: "ghost", fillsParties: false });
    expect(codes(m)).toContain("M100");
  });

  it("M200/M201 for taxonomy rules referencing unknowns", () => {
    const m = base();
    m.tier = 1;
    m.taxonomy = {
      labels: [{ name: "hot", description: "hot" }],
      rules: [
        { label: "cold", when: { field: "title", op: "isNotEmpty" } }, // M201 label
        { label: "hot", when: { field: "nope", op: "isNotEmpty" } }, // M200 field
      ],
      promptTemplate: "t",
    };
    const c = codes(m);
    expect(c).toContain("M200");
    expect(c).toContain("M201");
  });

  it("M111 when a value op omits its value", () => {
    const m = base();
    m.tier = 1;
    m.taxonomy = {
      labels: [{ name: "hot", description: "h" }],
      rules: [{ label: "hot", when: { field: "stage", op: "equals" } }],
      promptTemplate: "t",
    };
    expect(codes(m)).toContain("M111");
  });

  it("M102 when a field-catalog axis is neither neutral nor declared", () => {
    const m = base();
    m.tier = 2;
    m.taxonomy = { labels: [{ name: "x", description: "x" }], rules: [], promptTemplate: "t" };
    m.fieldCatalog = { filterable: ["ghostfield"], groupable: [], sortable: [] };
    expect(codes(m)).toContain("M102");
  });

  it("allows neutral axes and declared fields in the catalog", () => {
    const m = base();
    m.tier = 2;
    m.taxonomy = { labels: [{ name: "x", description: "x" }], rules: [], promptTemplate: "t" };
    m.fieldCatalog = { filterable: ["label", "stage"], groupable: ["band"], sortable: ["dueDate"] };
    expect(codes(m)).not.toContain("M102");
  });

  it("M400/M401/M402 tier gating", () => {
    const t1 = base();
    t1.tier = 1;
    expect(codes(t1)).toContain("M400");

    const t2 = base();
    t2.tier = 2;
    t2.taxonomy = { labels: [{ name: "x", description: "x" }], rules: [], promptTemplate: "t" };
    expect(codes(t2)).toContain("M401");

    const t3 = base();
    t3.tier = 3;
    t3.taxonomy = { labels: [{ name: "x", description: "x" }], rules: [], promptTemplate: "t" };
    t3.fieldCatalog = { filterable: ["label"], groupable: [], sortable: [] };
    expect(codes(t3)).toContain("M402");
  });
});

describe("checkCodeSeam", () => {
  const binding: CodeBinding = {
    objectTypes: { widget: { properties: ["title", "stage", "updated"], lastModifiedProp: "updated" } },
    executors: new Set(["v.act"]),
  };

  it("passes when manifest fields match the code binding", () => {
    expect(checkCodeSeam(base(), binding)).toEqual([]);
  });

  it("M310 when the manifest declares a field the code never requests", () => {
    const m = base();
    m.objectTypes[0]!.fields.push({ name: "extra", kind: "string" });
    expect(checkCodeSeam(m, binding).map((e) => e.code)).toContain("M310");
  });

  it("M311 when the code requests a property the manifest omits", () => {
    const m = base();
    const fields = m.objectTypes[0]!.fields;
    fields.splice(
      fields.findIndex((f) => f.name === "stage"),
      1,
    );
    expect(checkCodeSeam(m, binding).map((e) => e.code)).toContain("M311");
  });

  it("M312 when lastModifiedProp disagrees with the code", () => {
    const seam: CodeBinding = {
      objectTypes: { widget: { properties: ["title", "stage", "updated"], lastModifiedProp: "changed" } },
      executors: new Set(),
    };
    expect(checkCodeSeam(base(), seam).map((e) => e.code)).toContain("M312");
  });

  it("M300 when an action names an executor no code registers", () => {
    const m = base();
    m.tier = 3;
    m.actions.push({ name: "act", safety: "safe-write", target: "widget", params: [], executorRef: "v.ghost" });
    expect(checkCodeSeam(m, { ...binding, executors: new Set() }).map((e) => e.code)).toContain("M300");
  });
});
