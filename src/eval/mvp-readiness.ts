import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createMvpRuntime } from "../mvp/runtime.js";

export type MvpReadinessMode = "demo" | "validated";

export interface MvpReadinessInput {
  files: Set<string>;
  scripts: Record<string, string>;
}

export interface MvpReadinessResult {
  ok: boolean;
  mode: MvpReadinessMode;
  checks: Array<{ name: string; ok: boolean; issues: string[] }>;
}

const DEMO_FILES = [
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
] as const;

const VALIDATED_FILES = [
  "src/mvp/composio-connectors.test.ts",
  "src/mvp/runtime.test.ts",
  "src/server/server.test.ts",
  "src/ui/App.test.tsx",
] as const;

const REQUIRED_SCRIPTS = [
  "demo",
  "demo:server",
  "mvp:demo-check",
  "mvp:validated-check",
  "test",
  "typecheck",
  "build",
] as const;

export function assessMvpReadiness(
  input: MvpReadinessInput,
  mode: MvpReadinessMode,
): MvpReadinessResult {
  const checks = [
    fileCheck(input.files, DEMO_FILES, "connector-neutral MVP artifacts"),
    scriptCheck(input.scripts),
    contractCheck(),
  ];
  if (mode === "validated") {
    checks.push(fileCheck(input.files, VALIDATED_FILES, "automated proof coverage"));
  }
  return { ok: checks.every((check) => check.ok), mode, checks };
}

function fileCheck(
  files: Set<string>,
  required: readonly string[],
  name: string,
): MvpReadinessResult["checks"][number] {
  const issues = required.filter((file) => !files.has(file)).map((file) => `missing ${file}`);
  return { name, ok: issues.length === 0, issues };
}

function scriptCheck(scripts: Record<string, string>): MvpReadinessResult["checks"][number] {
  const issues = REQUIRED_SCRIPTS.filter((script) => !scripts[script]).map(
    (script) => `missing npm script ${script}`,
  );
  return { name: "operator and verification scripts", ok: issues.length === 0, issues };
}

function contractCheck(): MvpReadinessResult["checks"][number] {
  const issues: string[] = [];
  try {
    const runtime = createMvpRuntime(() => new Date("2026-07-13T16:00:00.000Z"));
    const state = runtime.bootstrap();
    if (state.sources.length < 2) issues.push("need at least two contract fixtures");
    if (state.sources.some((source) => /gmail|hubspot/i.test(source.id))) {
      issues.push("primary MVP fixtures must not be Gmail or HubSpot");
    }
    if (state.workspace?.manifest.auth.strategy !== "none") {
      issues.push("default MVP workspace must require no credentials");
    }
    const second = state.sources[1];
    if (!second) issues.push("second contract fixture missing");
    else {
      const workspace = runtime.generate({
        sourceId: second.id,
        intent: { goal: "Show records that need attention", focus: "attention", layout: "board" },
      });
      if (workspace.spec.schemaVersion !== 1) issues.push("second fixture did not compile to AppSpec v1");
      if (workspace.records.length === 0) issues.push("second fixture produced no records");
    }
  } catch (error) {
    issues.push(error instanceof Error ? error.message : String(error));
  }
  return { name: "two-fixture contract proof", ok: issues.length === 0, issues };
}

async function buildInput(cwd = process.cwd()): Promise<MvpReadinessInput> {
  const packageJson = JSON.parse(await readFile(resolve(cwd, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
  };
  const knownFiles = [...DEMO_FILES, ...VALIDATED_FILES];
  return {
    files: new Set(knownFiles.filter((file) => existsSync(resolve(cwd, file)))),
    scripts: packageJson.scripts ?? {},
  };
}

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function modeFromArg(): MvpReadinessMode {
  const raw = argValue("--mode") ?? "demo";
  if (raw === "demo" || raw === "validated") return raw;
  console.error("--mode must be demo or validated");
  process.exit(2);
}

async function main(): Promise<void> {
  const mode = modeFromArg();
  const result = assessMvpReadiness(await buildInput(), mode);
  console.log(`MVP readiness (${mode}): ${result.ok ? "PASS" : "FAIL"}`);
  for (const check of result.checks) {
    console.log(`- ${check.name}: ${check.ok ? "PASS" : "FAIL"}`);
    for (const issue of check.issues) console.log(`  - ${issue}`);
  }
  console.log("- note: Composio-managed connectors do not replace the credential-free two-fixture proof bar.");
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  });
}
