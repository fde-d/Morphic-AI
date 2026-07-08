import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW_SPEC } from "../viewspec/types.js";
import { applyOverlay } from "./overlay.js";
import { defaultAppSpec } from "./types.js";

describe("applyOverlay", () => {
  it("renames views and changes the default view deterministically", () => {
    const base = defaultAppSpec("hubspot", "HubSpot");
    const result = applyOverlay(base, [
      {
        id: "add-1",
        kind: "add-view",
        view: {
          id: "deadlines",
          label: "Deadlines",
          spec: { ...DEFAULT_VIEW_SPEC, title: "Deadlines" },
        },
      },
      { id: "rename-1", kind: "rename-view", viewId: "deadlines", label: "Urgent deadlines" },
      { id: "default-1", kind: "set-default-view", viewId: "deadlines" },
    ]);

    expect(result.dropped).toEqual([]);
    expect(result.spec.defaultViewId).toBe("deadlines");
    expect(result.spec.views.find((view) => view.id === "deadlines")?.label).toBe("Urgent deadlines");
  });

  it("surfaces orphaned refinements instead of silently dropping them", () => {
    const result = applyOverlay(defaultAppSpec(), [
      { id: "rename-1", kind: "rename-view", viewId: "missing", label: "Gone" },
    ]);

    expect(result.dropped).toEqual([{ opId: "rename-1", reason: 'View "missing" no longer exists.' }]);
  });
});
