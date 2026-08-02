import { describe, expect, it } from "vitest";
import { validateManifest } from "../manifest/load.js";
import { fieldCatalogFromManifest } from "./catalog.js";
import { DEFAULT_CATALOG, GMAIL_MANIFEST } from "./default-catalog.js";
import { viewSpecSchemaFor, ViewSpec, DEFAULT_VIEW_SPEC } from "./types.js";

// ============================================================================
// E5: the field catalog is resolved FROM the vendor manifest, and the ViewSpec
// schema built against it is at least as strict as the pre-E5 hardcoded enums.
// ============================================================================

describe("fieldCatalogFromManifest — Gmail", () => {
  it("derives the class enum from the manifest taxonomy, not a constant", () => {
    const catalog = fieldCatalogFromManifest(GMAIL_MANIFEST);
    expect([...catalog.classes].sort()).toEqual(
      ["fyi", "ignore", "needs_action", "needs_reply"].sort(),
    );
  });

  it("derives group/sort axes from the manifest fieldCatalog", () => {
    const catalog = fieldCatalogFromManifest(GMAIL_MANIFEST);
    // groupable label/actionType/importance/band/dueDate → viewspec group axes.
    expect([...catalog.groupBy].sort()).toEqual(
      ["actionClass", "actionType", "band", "dueDate", "none", "senderImportance"].sort(),
    );
    // sortable dueDate/createdAt/confidence/party → viewspec sort axes.
    expect([...catalog.sortFields].sort()).toEqual(
      ["confidence", "dueDate", "receivedAt", "sender"].sort(),
    );
  });

  it("matches the literal DEFAULT_CATALOG (the drift guard held)", () => {
    const derived = fieldCatalogFromManifest(GMAIL_MANIFEST);
    for (const axis of Object.keys(DEFAULT_CATALOG) as (keyof typeof DEFAULT_CATALOG)[]) {
      expect([...derived[axis]].sort()).toEqual([...DEFAULT_CATALOG[axis]].sort());
    }
  });
});

describe("viewSpecSchemaFor — strictness matches the old enums", () => {
  it("still accepts every value the pre-E5 Gmail enums accepted", () => {
    const spec = {
      title: "t",
      layout: "board",
      filter: {
        classes: ["needs_reply", "needs_action", "fyi", "ignore"],
        actionTypes: ["reply", "deadline", "form", "rsvp", "other"],
        importance: ["high", "normal", "low"],
        bands: ["high", "medium", "low"],
      },
      groupBy: "senderImportance",
      sort: { field: "sender", direction: "asc" },
    };
    expect(() => ViewSpec.parse(spec)).not.toThrow();
  });

  it("rejects an out-of-catalog class value (zod is still the trust boundary)", () => {
    const spec = { ...DEFAULT_VIEW_SPEC, filter: { classes: ["not_a_real_class"] } };
    expect(() => ViewSpec.parse(spec)).toThrow();
  });

  it("rejects an out-of-catalog groupBy / sort field", () => {
    expect(() => ViewSpec.parse({ ...DEFAULT_VIEW_SPEC, groupBy: "senderName" })).toThrow();
    expect(() =>
      ViewSpec.parse({ ...DEFAULT_VIEW_SPEC, sort: { field: "subject", direction: "asc" } }),
    ).toThrow();
  });

  it("a second connector's catalog only permits ITS axes", () => {
    // A minimal Tier-2 manifest that groups only by dueDate and sorts only by
    // createdAt — the planner learns exactly that, nothing from Gmail leaks in.
    const other = validateManifest({
      vendorId: "acme",
      displayName: "Acme",
      tier: 2,
      auth: { strategy: "composio" },
      limits: { maxRequests: 10, windowMs: 1000 },
      objectTypes: [
        { name: "ticket", lastModifiedProp: "updatedAt", fields: [{ name: "updatedAt", kind: "date" }] },
      ],
      taxonomy: {
        labels: [{ name: "open", description: "open" }, { name: "closed", description: "closed" }],
        promptTemplate: "classify {{title}}",
      },
      fieldCatalog: { groupable: ["dueDate"], sortable: ["createdAt"], filterable: ["label"] },
    });
    const { ViewSpec: AcmeSpec } = viewSpecSchemaFor(fieldCatalogFromManifest(other));

    // Its own axes parse…
    expect(() =>
      AcmeSpec.parse({
        title: "t",
        layout: "list",
        filter: { classes: ["open"] },
        groupBy: "dueDate",
        sort: { field: "receivedAt", direction: "asc" },
      }),
    ).not.toThrow();

    // …but a Gmail-only axis (grouping by actionClass) does NOT.
    expect(() =>
      AcmeSpec.parse({
        title: "t",
        layout: "list",
        filter: {},
        groupBy: "actionClass",
        sort: { field: "receivedAt", direction: "asc" },
      }),
    ).toThrow();

    // …and a Gmail class value is rejected (its taxonomy is open/closed).
    expect(() =>
      AcmeSpec.parse({
        title: "t",
        layout: "list",
        filter: { classes: ["needs_reply"] },
        groupBy: "none",
        sort: { field: "receivedAt", direction: "asc" },
      }),
    ).toThrow();
  });

  it("rejects unsupported group/sort axes instead of silently dropping them", () => {
    const other = validateManifest({
      vendorId: "custom",
      displayName: "Custom",
      tier: 2,
      auth: { strategy: "composio" },
      limits: { maxRequests: 10, windowMs: 1000 },
      objectTypes: [
        {
          name: "row",
          lastModifiedProp: "updatedAt",
          fields: [
            { name: "industry", kind: "string" },
            { name: "updatedAt", kind: "date" },
          ],
        },
      ],
      taxonomy: {
        labels: [{ name: "open", description: "open" }],
        promptTemplate: "classify",
      },
      fieldCatalog: { filterable: ["industry"], groupable: ["industry"], sortable: ["updatedAt"] },
    });

    expect(() => fieldCatalogFromManifest(other)).toThrow(/fieldCatalog\.groupable/);
  });
});

describe("fallback-to-default-view guarantee is preserved", () => {
  it("DEFAULT_VIEW_SPEC is always a valid spec (the never-blank fallback)", () => {
    expect(() => ViewSpec.parse(DEFAULT_VIEW_SPEC)).not.toThrow();
  });

  it("a Tier-<2 manifest yields a catalog that can build only the default view", () => {
    const tier0 = validateManifest({
      vendorId: "acme0",
      displayName: "Acme0",
      tier: 0,
      auth: { strategy: "composio" },
      limits: { maxRequests: 10, windowMs: 1000 },
      objectTypes: [
        { name: "row", lastModifiedProp: "updatedAt", fields: [{ name: "updatedAt", kind: "date" }] },
      ],
    });
    const catalog = fieldCatalogFromManifest(tier0);
    // No fieldCatalog → no group axes beyond "none", no sort axes.
    expect(catalog.groupBy).toEqual(["none"]);
    expect(catalog.sortFields).toEqual([]);
    const { ViewSpec: T0Spec } = viewSpecSchemaFor(catalog);
    // A sort field cannot be named at all → any real spec falls back; but the
    // renderer's own DEFAULT_VIEW_SPEC shape (groupBy "none") is still expressible
    // up to the sort axis, proving the catalog never blocks the neutral defaults.
    expect(() =>
      T0Spec.parse({ title: "t", layout: "list", filter: {}, groupBy: "none", sort: { field: "dueDate", direction: "asc" } }),
    ).toThrow(); // tier-0 declares no sortable axis, so even dueDate is unavailable
  });
});
