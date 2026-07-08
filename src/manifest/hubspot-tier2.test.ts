import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HUBSPOT_WRITE_ACTIONS } from "../connectors/hubspot/executors.js";
import { hubspotCodeBinding } from "../connectors/hubspot/manifest-binding.js";
import {
  HUBSPOT_OBJECT_TYPES,
  LAST_MODIFIED_PROP,
  PROPERTIES,
} from "../connectors/hubspot/types.js";
import { fieldCatalogFromManifest } from "../viewspec/catalog.js";
import { loadManifest } from "./load.js";

const examples = join(dirname(fileURLToPath(import.meta.url)), "examples");
const readHubSpot = () => readFileSync(join(examples, "hubspot.manifest.json"), "utf8");

const HUBSPOT_LABELS = [
  "stalled_deal",
  "overdue_task",
  "unanswered_ticket",
  "fyi",
] as const;

function requestedHubSpotProperties(): string[] {
  const props = new Set<string>();
  for (const objectType of HUBSPOT_OBJECT_TYPES) {
    for (const prop of PROPERTIES[objectType]) props.add(prop);
    props.add(LAST_MODIFIED_PROP[objectType]);
  }
  return [...props].sort();
}

describe("HubSpot Tier 2 manifest", () => {
  it("loads with its code seam as Tier 2 and declares the HubSpot taxonomy", () => {
    const manifest = loadManifest(readHubSpot(), { codeBinding: hubspotCodeBinding() });

    expect(manifest.vendorId).toBe("hubspot");
    expect(manifest.tier).toBe(2);
    expect(manifest.taxonomy?.labels.map((l) => l.name)).toEqual(HUBSPOT_LABELS);
    expect(manifest.taxonomy?.rules.map((r) => r.label)).toEqual(
      expect.arrayContaining([...HUBSPOT_LABELS]),
    );
  });

  it("exposes every connector-requested HubSpot property in the filter catalog", () => {
    const manifest = loadManifest(readHubSpot(), { codeBinding: hubspotCodeBinding() });
    const filterable = new Set(manifest.fieldCatalog?.filterable ?? []);

    for (const prop of requestedHubSpotProperties()) {
      expect(filterable.has(prop), prop).toBe(true);
    }
  });

  it("feeds the E5 catalog resolver with HubSpot classes and neutral axes", () => {
    const manifest = loadManifest(readHubSpot(), { codeBinding: hubspotCodeBinding() });
    const catalog = fieldCatalogFromManifest(manifest);

    expect([...catalog.classes].sort()).toEqual([...HUBSPOT_LABELS].sort());
    expect(catalog.groupBy).toEqual(
      expect.arrayContaining(["none", "actionClass", "band", "dueDate"]),
    );
    expect(catalog.sortFields).toEqual(
      expect.arrayContaining(["dueDate", "receivedAt", "confidence", "sender"]),
    );
  });

  it("declares the E4 safe-write action refs that HubSpot code registers", () => {
    const manifest = loadManifest(readHubSpot(), { codeBinding: hubspotCodeBinding() });

    expect(manifest.actions.map((a) => a.executorRef)).toEqual(
      HUBSPOT_WRITE_ACTIONS.map((a) => a.executorRef),
    );
    expect(manifest.actions.map((a) => [a.name, a.target])).toEqual(
      HUBSPOT_WRITE_ACTIONS.map((a) => [a.name, a.target]),
    );
  });
});
