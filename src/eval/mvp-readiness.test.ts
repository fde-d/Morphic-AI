import { describe, expect, it } from "vitest";
import { assessMvpReadiness, type MvpReadinessInput } from "./mvp-readiness.js";

const demoFiles = [
  "docs/planning/mvp-architecture.md",
  "src/mvp/types.ts",
  "src/mvp/connector.ts",
  "src/mvp/compiler.ts",
  "src/mvp/fixtures.ts",
  "src/mvp/composio-readonly-adapter.ts",
  "src/mvp/composio-connectors.ts",
  "src/mvp/runtime.ts",
  "src/mvp/view.ts",
  "public/privacy.html",
  "public/data-deletion.html",
];

const proofFiles = [
  "src/mvp/composio-connectors.test.ts",
  "src/mvp/runtime.test.ts",
  "src/server/server.test.ts",
  "src/ui/App.test.tsx",
];

function input(overrides: Partial<MvpReadinessInput> = {}): MvpReadinessInput {
  return {
    files: new Set([...demoFiles, ...proofFiles]),
    scripts: {
      demo: "tsx src/demo/run.ts",
      "demo:server": "tsx src/server/demo-server.ts",
      "mvp:demo-check": "tsx src/eval/mvp-readiness.ts --mode demo",
      "mvp:validated-check": "tsx src/eval/mvp-readiness.ts --mode validated",
      test: "vitest run",
      typecheck: "tsc --noEmit",
      build: "tsc --noEmit && vite build",
    },
    ...overrides,
  };
}

describe("assessMvpReadiness", () => {
  it("passes demo readiness with the credential-free two-fixture runtime", () => {
    const result = assessMvpReadiness(input(), "demo");
    expect(result.ok).toBe(true);
    expect(result.checks.find((check) => check.name === "two-fixture contract proof")?.ok).toBe(true);
  });

  it("fails when a core connector-neutral artifact is missing", () => {
    const result = assessMvpReadiness(
      input({ files: new Set(demoFiles.filter((file) => file !== "src/mvp/runtime.ts")) }),
      "demo",
    );
    expect(result.ok).toBe(false);
    expect(result.checks.flatMap((check) => check.issues)).toContain("missing src/mvp/runtime.ts");
  });

  it("keeps validated readiness stricter than the showable demo", () => {
    const result = assessMvpReadiness(input({ files: new Set(demoFiles) }), "validated");
    expect(result.ok).toBe(false);
    expect(result.checks.find((check) => check.name === "automated proof coverage")?.ok).toBe(false);
  });

  it("passes validated readiness when conformance, API, and UI proof files exist", () => {
    expect(assessMvpReadiness(input(), "validated").ok).toBe(true);
  });
});
