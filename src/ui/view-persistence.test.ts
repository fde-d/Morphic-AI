import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_VIEW_SPEC } from "../viewspec/types.js";
import { clearViewSpec, loadViewSpec, saveViewSpec } from "./view-persistence.js";

describe("view persistence", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips a saved spec", () => {
    saveViewSpec(DEFAULT_VIEW_SPEC);
    expect(loadViewSpec()).toEqual(DEFAULT_VIEW_SPEC);
  });

  it("returns null when nothing is stored", () => {
    expect(loadViewSpec()).toBeNull();
  });

  it("clear removes the stored spec", () => {
    saveViewSpec(DEFAULT_VIEW_SPEC);
    clearViewSpec();
    expect(loadViewSpec()).toBeNull();
  });

  it("drops (and clears) an invalid stored value", () => {
    localStorage.setItem("triage.viewspec.v1", JSON.stringify({ layout: "hologram" }));
    expect(loadViewSpec()).toBeNull();
    expect(localStorage.getItem("triage.viewspec.v1")).toBeNull();
  });

  it("drops corrupt JSON", () => {
    localStorage.setItem("triage.viewspec.v1", "{not json");
    expect(loadViewSpec()).toBeNull();
  });
});
