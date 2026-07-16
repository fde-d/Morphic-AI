import { existsSync, statSync, unlinkSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LOCAL_DATA_FILES = [
  "data/spine.json",
  "data/notify.json",
  "data/.api-token",
] as const;

export interface LocalDataWipeEntry {
  file: string;
  path: string;
  existed: boolean;
  removed: boolean;
  error?: string;
}

export interface LocalDataWipeResult {
  dryRun: boolean;
  entries: LocalDataWipeEntry[];
  warnings: string[];
}

export interface LocalDataWipeOptions {
  cwd?: string;
  dryRun?: boolean;
  files?: readonly string[];
}

export function wipeLocalData(opts: LocalDataWipeOptions = {}): LocalDataWipeResult {
  const cwd = resolve(opts.cwd ?? process.cwd());
  const dryRun = opts.dryRun ?? false;
  const files = opts.files ?? LOCAL_DATA_FILES;
  const entries = files.map((file) => wipeFile(cwd, file, dryRun));

  return {
    dryRun,
    entries,
    warnings: [
      "This removes local gitignored app state only.",
      "It does not revoke Composio-managed accounts or edit .env; remove connected accounts in Composio and rotate COMPOSIO_API_KEY separately.",
    ],
  };
}

function wipeFile(cwd: string, file: string, dryRun: boolean): LocalDataWipeEntry {
  const target = safeDataFile(cwd, file);
  const existed = existsSync(target);
  const entry: LocalDataWipeEntry = { file, path: target, existed, removed: false };

  if (!existed) return entry;

  try {
    if (statSync(target).isDirectory()) {
      return { ...entry, error: "refusing to remove a directory" };
    }
    if (!dryRun) {
      unlinkSync(target);
      entry.removed = true;
    }
    return entry;
  } catch (err) {
    return { ...entry, error: err instanceof Error ? err.message : String(err) };
  }
}

function safeDataFile(cwd: string, file: string): string {
  const dataDir = resolve(cwd, "data");
  const target = resolve(cwd, file);
  if (!isWithin(dataDir, target)) {
    throw new Error(`Refusing to wipe outside data/: ${file}`);
  }
  return target;
}

function isWithin(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === "" || (!!rel && !rel.startsWith("..") && !isAbsolute(rel));
}

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function main(): void {
  const dryRun = flag("--dry-run");
  const confirmed = flag("--yes");

  if (!dryRun && !confirmed) {
    console.error("Refusing to delete local data without --yes. Preview with `npm run data:wipe:dry-run`.");
    process.exit(2);
  }

  const result = wipeLocalData({ dryRun });
  console.log(`Local data wipe: ${dryRun ? "DRY RUN" : "DONE"}`);
  for (const entry of result.entries) {
    const state = entry.error
      ? `ERROR ${entry.error}`
      : entry.removed
        ? "removed"
        : entry.existed
          ? "would remove"
          : "not found";
    console.log(`- ${entry.file}: ${state}`);
  }
  for (const warning of result.warnings) console.log(`- ${warning}`);

  if (result.entries.some((entry) => entry.error)) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
