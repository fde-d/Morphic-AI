import { describe, expect, it } from "vitest";
import { checkConnectorPr } from "./connector-pr-guard.js";

describe("connector PR guard", () => {
  it("does not enforce PRs without a connector label", () => {
    expect(
      checkConnectorPr({
        labels: ["docs"],
        files: ["src/spine/types.ts"],
      }),
    ).toEqual({ ok: true, enforced: false, issues: [] });
  });

  it("allows connector-local code and that connector's manifest", () => {
    expect(
      checkConnectorPr({
        labels: ["connector:zendesk"],
        files: [
          "src/connectors/zendesk/client.ts",
          "src/connectors/zendesk/map.ts",
          "src/manifest/examples/zendesk.manifest.json",
        ],
      }).ok,
    ).toBe(true);
  });

  it("rejects engine-core and other-vendor manifest changes", () => {
    const result = checkConnectorPr({
      labels: ["connector:zendesk"],
      files: ["src/spine/types.ts", "src/manifest/examples/hubspot.manifest.json"],
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([
      "src/spine/types.ts is outside src/connectors/zendesk/ and src/manifest/examples/zendesk.manifest.json",
      "src/manifest/examples/hubspot.manifest.json is outside src/connectors/zendesk/ and src/manifest/examples/zendesk.manifest.json",
    ]);
  });

  it("rejects ambiguous multi-connector labels", () => {
    const result = checkConnectorPr({
      labels: ["connector:zendesk", "connector:shopify"],
      files: ["src/connectors/zendesk/client.ts"],
    });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([
      "connector PRs must have exactly one connector:<vendor> label; found zendesk, shopify",
    ]);
  });
});
