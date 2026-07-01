// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildWriter } from "./build-writer.js";
import { MockWriter } from "./writer.js";

describe("buildWriter", () => {
  it("uses the mock when no refresh token is present", () => {
    expect(buildWriter({} as NodeJS.ProcessEnv)).toBeInstanceOf(MockWriter);
  });

  it("uses the mock when ACTIONS=mock, even with a token", () => {
    const env = { GOOGLE_REFRESH_TOKEN: "rt", ACTIONS: "mock" } as unknown as NodeJS.ProcessEnv;
    expect(buildWriter(env)).toBeInstanceOf(MockWriter);
  });
});
