import { describe, expect, it } from "vitest";
import { SPINE_PATH, storePathFromEnv } from "./deps.js";

describe("storePathFromEnv", () => {
  it("defaults to the normal local spine", () => {
    expect(storePathFromEnv({} as NodeJS.ProcessEnv)).toBe(SPINE_PATH);
  });

  it("allows a sidecar demo spine without touching the normal local spine", () => {
    expect(storePathFromEnv({ MORPHIC_SPINE_PATH: "data/demo-spine.json" } as NodeJS.ProcessEnv)).toBe(
      "data/demo-spine.json",
    );
  });

  it("treats a blank override as unset", () => {
    expect(storePathFromEnv({ MORPHIC_SPINE_PATH: "   " } as NodeJS.ProcessEnv)).toBe(SPINE_PATH);
  });
});
