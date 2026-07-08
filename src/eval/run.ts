import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MockClassifier } from "../classify/mock-classifier.js";
import { ClaudeClassifier } from "../classify/claude-classifier.js";
import { loadDotEnv } from "../env.js";
import type { Classifier } from "../classify/types.js";
import { loadCorpus } from "./corpus.js";
import { computeMetrics, type EvalCase } from "./metrics.js";

// Eval harness CLI (design T2 / E6). Runs a classifier over one or more frozen
// labeled corpora and gates recall per vendor, not globally. That prevents a
// strong Gmail corpus from hiding a weak HubSpot corpus.
//
//   npm run eval
//   npm run eval:mock
//   npm run eval:hubspot:mock
//   ... -- --corpus path --vendor hubspot --gate 0.95

interface Args {
  mock: boolean;
  corpora: string[];
  vendor: string | null;
  gate: number;
  minPrecision: number;
  precisionHard: boolean;
}

function parseArgs(argv: string[], here: string): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const getAll = (flag: string): string[] => {
    const out: string[] = [];
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === flag && argv[i + 1]) out.push(argv[i + 1]!);
    }
    return out;
  };
  const corpora = getAll("--corpus");
  return {
    mock: argv.includes("--mock"),
    corpora:
      corpora.length > 0
        ? corpora.map((path) => resolve(path))
        : [resolve(here, "../../eval/corpus.seed.jsonl")],
    vendor: get("--vendor") ?? null,
    gate: Number(get("--gate") ?? "0.95"),
    minPrecision: Number(get("--min-precision") ?? "0"),
    precisionHard: argv.includes("--precision-hard"),
  };
}

function pickClassifier(mock: boolean): { classifier: Classifier; label: string } {
  if (mock) return { classifier: new MockClassifier(), label: "mock (heuristic baseline)" };
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(
      "No ANTHROPIC_API_KEY set. Run `npm run eval:mock` for the keyless baseline, " +
        "or add a key to .env for the real classifier.",
    );
    process.exit(2);
  }
  return { classifier: new ClaudeClassifier(), label: "claude (real)" };
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  loadDotEnv();
  const here = dirname(fileURLToPath(import.meta.url));
  const args = parseArgs(process.argv.slice(2), here);
  const { classifier, label } = pickClassifier(args.mock);

  const corpus = (await Promise.all(args.corpora.map((path) => loadCorpus(path)))).flat();
  const filtered = args.vendor ? corpus.filter((entry) => entry.vendorId === args.vendor) : corpus;
  if (filtered.length === 0) {
    console.error(
      args.vendor
        ? `No rows for vendor "${args.vendor}" in ${args.corpora.join(", ")}.`
        : `Corpus ${args.corpora.join(", ")} is empty - add labeled rows first.`,
    );
    process.exit(2);
  }

  console.log(
    `Eval: ${label} over ${filtered.length} items across ${vendorGroups(filtered).size} vendor(s) ` +
      `(gate: per-vendor recall >= ${pct(args.gate)})\n`,
  );

  const cases: EvalCase[] = [];
  for (const entry of filtered) {
    const c = await classifier.classify(entry.message);
    cases.push({
      id: entry.message.meta.id,
      vendorId: entry.vendorId,
      predicted: c.actionClass,
      actual: entry.label,
    });
  }

  let recallPassed = true;
  let precisionFailed = false;
  for (const [vendorId, vendorCases] of vendorGroups(cases)) {
    const m = computeMetrics(vendorCases);
    console.log(`[${vendorId}] ${vendorCases.length} items`);
    console.log(`  recall (action required) : ${pct(m.recall)}   <- gate`);
    console.log(`  precision                : ${pct(m.precision)}`);
    console.log(`  f1                       : ${pct(m.f1)}`);
    console.log(`  4-class accuracy         : ${pct(m.classAccuracy)}`);
    console.log(
      `  confusion (action)       : TP=${m.truePositive} FP=${m.falsePositive} TN=${m.trueNegative} FN=${m.falseNegative}`,
    );

    if (m.falseNegatives.length > 0) {
      console.log(`\n  MISSED action items for ${vendorId}:`);
      for (const fn of m.falseNegatives) {
        console.log(`    - ${fn.id}: predicted ${fn.predicted}, actual ${fn.actual}`);
      }
    }

    const vendorRecallPassed = m.recall >= args.gate;
    console.log(
      `\n${vendorRecallPassed ? "PASS" : "FAIL"}: ${vendorId} recall ${pct(m.recall)} ${
        vendorRecallPassed ? ">=" : "<"
      } ${pct(args.gate)}`,
    );
    if (!vendorRecallPassed) recallPassed = false;

    if (args.minPrecision > 0) {
      const ok = m.precision >= args.minPrecision;
      const tag = ok ? "PASS" : args.precisionHard ? "FAIL" : "WARN";
      console.log(
        `${tag}: ${vendorId} precision ${pct(m.precision)} ${ok ? ">=" : "<"} ${pct(args.minPrecision)}` +
          `${!ok && !args.precisionHard ? " (tripwire - recall is the release gate)" : ""}`,
      );
      if (!ok && args.precisionHard) precisionFailed = true;
    }
    console.log("");
  }

  process.exit(recallPassed && !precisionFailed ? 0 : 1);
}

function vendorGroups<T extends { vendorId?: string }>(cases: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const c of cases) {
    const vendorId = c.vendorId ?? "gmail";
    const group = groups.get(vendorId) ?? [];
    group.push(c);
    groups.set(vendorId, group);
  }
  return groups;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(2);
});
