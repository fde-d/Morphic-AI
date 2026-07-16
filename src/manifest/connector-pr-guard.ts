import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export interface ConnectorGuardInput {
  labels: string[];
  files: string[];
}

export interface ConnectorGuardResult {
  ok: boolean;
  enforced: boolean;
  vendor?: string;
  issues: string[];
}

const CONNECTOR_LABEL = /^connector:([a-z0-9_-]+)$/i;

export function checkConnectorPr(input: ConnectorGuardInput): ConnectorGuardResult {
  const connectorLabels = input.labels
    .map((label) => CONNECTOR_LABEL.exec(label))
    .filter((m): m is RegExpExecArray => !!m);

  if (connectorLabels.length === 0) {
    return { ok: true, enforced: false, issues: [] };
  }

  const vendors = [...new Set(connectorLabels.map((m) => m[1]!.toLowerCase()))];
  if (vendors.length !== 1) {
    return {
      ok: false,
      enforced: true,
      issues: [`connector PRs must have exactly one connector:<vendor> label; found ${vendors.join(", ")}`],
    };
  }

  const vendor = vendors[0]!;
  const issues = input.files
    .map(normalizePath)
    .filter((file) => file.length > 0)
    .filter((file) => !isAllowedConnectorFile(file, vendor))
    .map((file) => `${file} is outside src/connectors/${vendor}/ and src/manifest/examples/${vendor}.manifest.json`);

  return { ok: issues.length === 0, enforced: true, vendor, issues };
}

function isAllowedConnectorFile(file: string, vendor: string): boolean {
  return file.startsWith(`src/connectors/${vendor}/`) || file === `src/manifest/examples/${vendor}.manifest.json`;
}

function normalizePath(file: string): string {
  return file.trim().replace(/\\/g, "/");
}

function labelsFromEvent(path: string): string[] {
  const event = JSON.parse(readFileSync(path, "utf8")) as {
    pull_request?: { labels?: { name?: string }[] };
  };
  return event.pull_request?.labels?.map((label) => label.name ?? "").filter(Boolean) ?? [];
}

function changedFiles(base: string, head: string): string[] {
  const result = spawnSync("git", ["diff", "--name-only", `${base}...${head}`], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `git diff exited with ${result.status}`);
  }
  return result.stdout.split(/\r?\n/).filter(Boolean);
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const labels =
    argValue("--labels")?.split(",").filter(Boolean) ??
    (process.env.GITHUB_EVENT_PATH ? labelsFromEvent(process.env.GITHUB_EVENT_PATH) : []);
  const files =
    argValue("--files")?.split(",").filter(Boolean) ??
    changedFiles(argValue("--base") ?? "origin/main", argValue("--head") ?? "HEAD");

  const result = checkConnectorPr({ labels, files });
  if (!result.enforced) {
    console.log("Connector guard: skipped (no connector:<vendor> label)");
    return;
  }

  if (result.ok) {
    console.log(`Connector guard: PASS connector:${result.vendor} (${files.length} changed file(s))`);
    return;
  }

  console.error(`Connector guard: FAIL${result.vendor ? ` connector:${result.vendor}` : ""}`);
  for (const issue of result.issues) console.error(`- ${issue}`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(2);
  });
}
