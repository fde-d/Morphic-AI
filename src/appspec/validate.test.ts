import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW_SPEC } from "../viewspec/types.js";
import { defaultAppSpec } from "./types.js";
import { validateAppSpec } from "./validate.js";

describe("validateAppSpec", () => {
  it("keeps valid views and reports invalid ones without all-or-nothing fallback", () => {
    const result = validateAppSpec({
      specVersion: 1,
      vendorId: "hubspot",
      title: "HubSpot follow-up console",
      defaultViewId: "bad",
      views: [
        { id: "good", label: "Good", spec: { ...DEFAULT_VIEW_SPEC, title: "Good" } },
        { id: "bad", label: "Bad", spec: { ...DEFAULT_VIEW_SPEC, layout: "hologram" } },
      ],
      actions: [],
    });

    expect(result.fallbackUsed).toBe(false);
    expect(result.spec.views.map((view) => view.id)).toEqual(["good"]);
    expect(result.spec.defaultViewId).toBe("good");
    expect(result.failedViews).toEqual([{ id: "bad", label: "Bad", reason: expect.any(String) }]);
  });

  it("falls back only when zero views validate", () => {
    const fallback = defaultAppSpec("hubspot", "Default HubSpot app");
    const result = validateAppSpec(
      {
        specVersion: 1,
        vendorId: "hubspot",
        title: "Broken",
        defaultViewId: "bad",
        views: [{ id: "bad", label: "Bad", spec: { layout: "hologram" } }],
        actions: [],
      },
      fallback,
    );

    expect(result.fallbackUsed).toBe(true);
    expect(result.spec).toEqual(fallback);
    expect(result.failedViews[0]?.id).toBe("bad");
  });
});
