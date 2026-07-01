// @vitest-environment node
// Server-side factory: run under node, not the global jsdom env — the Anthropic
// SDK refuses to construct when it detects a browser-like `window`.
import { describe, expect, it } from "vitest";
import { buildGenerator } from "./build-generator.js";
import { MockGenerator } from "./mock-generator.js";
import { ClaudeGenerator } from "./claude-generator.js";

describe("buildGenerator", () => {
  it("uses the mock when no API key is present", () => {
    expect(buildGenerator({} as NodeJS.ProcessEnv)).toBeInstanceOf(MockGenerator);
  });

  it("uses the mock when CLASSIFIER=mock, even with a key", () => {
    const env = { ANTHROPIC_API_KEY: "sk-x", CLASSIFIER: "mock" } as unknown as NodeJS.ProcessEnv;
    expect(buildGenerator(env)).toBeInstanceOf(MockGenerator);
  });

  it("uses Claude when a key is present", () => {
    const env = { ANTHROPIC_API_KEY: "sk-x" } as unknown as NodeJS.ProcessEnv;
    expect(buildGenerator(env)).toBeInstanceOf(ClaudeGenerator);
  });
});
