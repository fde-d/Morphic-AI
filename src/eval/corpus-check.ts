import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ActionClass, type ActionClass as ActionClassName } from "../spine/types.js";
import { loadCorpus, type CorpusEntry } from "./corpus.js";

const DEFAULT_CORPUS = "../../eval/corpus.seed.jsonl";

export interface CorpusCheckOptions {
  minRows: number;
  minPerLabel: number;
}

export interface CorpusCheckResult {
  ok: boolean;
  total: number;
  counts: Record<ActionClassName, number>;
  issues: string[];
}

export function assessCorpus(entries: CorpusEntry[], opts: CorpusCheckOptions): CorpusCheckResult {
  const counts = emptyCounts();
  const seen = new Set<string>();
  const issues: string[] = [];

  for (const entry of entries) {
    counts[entry.label] += 1;
    if (seen.has(entry.message.meta.id)) {
      issues.push(`duplicate id: ${entry.message.meta.id}`);
    }
    seen.add(entry.message.meta.id);
    if (entry.message.body.trim().length === 0) {
      issues.push(`${entry.message.meta.id} has an empty body`);
    }
  }

  if (entries.length < opts.minRows) {
    issues.push(`found ${entries.length} row(s), need ${opts.minRows}`);
  }

  for (const label of ActionClass.options) {
    if (counts[label] < opts.minPerLabel) {
      issues.push(`label ${label} has ${counts[label]} row(s), need ${opts.minPerLabel}`);
    }
  }

  return { ok: issues.length === 0, total: entries.length, counts, issues };
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const corpus = resolve(argValue("--corpus") ?? resolve(here, DEFAULT_CORPUS));
  const minRows = numberArg("--min", 10);
  const minPerLabel = numberArg("--min-per-label", 1);
  const result = assessCorpus(await loadCorpus(corpus), { minRows, minPerLabel });

  console.log(`Corpus check: ${result.ok ? "PASS" : "FAIL"}`);
  console.log(`Corpus: ${corpus}`);
  console.log(`Rows: ${result.total}/${minRows}`);
  for (const label of ActionClass.options) {
    console.log(`- ${label}: ${result.counts[label]}`);
  }

  for (const issue of result.issues) console.log(`- ${issue}`);
  process.exit(result.ok ? 0 : 1);
}

function emptyCounts(): Record<ActionClassName, number> {
  return Object.fromEntries(ActionClass.options.map((label) => [label, 0])) as Record<ActionClassName, number>;
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function numberArg(flag: string, fallback: number): number {
  const raw = argValue(flag);
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    console.error(`${flag} must be a non-negative integer`);
    process.exit(2);
  }
  return n;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(2);
  });
}
