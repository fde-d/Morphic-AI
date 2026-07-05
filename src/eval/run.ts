import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadDotEnv } from "../env.js";
import { loadCorpus } from "./corpus.js";
import { computeMetrics, type EvalCase } from "./metrics.js";
import { MockClassifier } from "../classify/mock-classifier.js";
import { ClaudeClassifier } from "../classify/claude-classifier.js";
import type { Classifier } from "../classify/types.js";

// ============================================================================
// Eval harness CLI (design T2). Runs the classifier over the frozen labeled
// corpus and gates on recall. This is the loop the whole product is built
// around: change the classifier, run `npm run eval`, read the recall number.
//
//   npm run eval            # real Claude classifier (needs ANTHROPIC_API_KEY)
//   npm run eval:mock       # deterministic baseline, no key needed
//   ... -- --corpus path --gate 0.95
// ============================================================================

interface Args {
  mock: boolean;
  corpus: string;
  gate: number;
  // Precision tripwire (E3 / codex #8). Recall alone can hide a precision
  // collapse from new manifest labels/descriptions or rule auto-includes. When
  // > 0, precision below this prints a WARN; it fails the run only with
  // --precision-hard, so recall stays the sole default release blocker.
  minPrecision: number;
  precisionHard: boolean;
}

function parseArgs(argv: string[], here: string): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    mock: argv.includes("--mock"),
    corpus: resolve(get("--corpus") ?? resolve(here, "../../eval/corpus.seed.jsonl")),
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

  const corpus = await loadCorpus(args.corpus);
  if (corpus.length === 0) {
    console.error(`Corpus ${args.corpus} is empty — add labeled rows first.`);
    process.exit(2);
  }

  console.log(`Eval: ${label} over ${corpus.length} emails (gate: recall >= ${pct(args.gate)})\n`);

  const cases: EvalCase[] = [];
  for (const entry of corpus) {
    const c = await classifier.classify(entry.message);
    cases.push({ id: entry.message.meta.id, predicted: c.actionClass, actual: entry.label });
  }

  const m = computeMetrics(cases);
  console.log(`  recall (action required) : ${pct(m.recall)}   <- gate`);
  console.log(`  precision                : ${pct(m.precision)}`);
  console.log(`  f1                       : ${pct(m.f1)}`);
  console.log(`  4-class accuracy         : ${pct(m.classAccuracy)}`);
  console.log(`  confusion (action)       : TP=${m.truePositive} FP=${m.falsePositive} TN=${m.trueNegative} FN=${m.falseNegative}`);

  if (m.falseNegatives.length > 0) {
    console.log(`\n  MISSED action emails (the ones that cost a grade/client):`);
    for (const fn of m.falseNegatives) {
      console.log(`    - ${fn.id}: predicted ${fn.predicted}, actual ${fn.actual}`);
    }
  }

  const recallPassed = m.recall >= args.gate;
  console.log(`\n${recallPassed ? "PASS" : "FAIL"}: recall ${pct(m.recall)} ${recallPassed ? ">=" : "<"} ${pct(args.gate)}`);

  // Precision tripwire (E3): reports always; only blocks under --precision-hard.
  let precisionFailed = false;
  if (args.minPrecision > 0) {
    const ok = m.precision >= args.minPrecision;
    const tag = ok ? "PASS" : args.precisionHard ? "FAIL" : "WARN";
    console.log(
      `${tag}: precision ${pct(m.precision)} ${ok ? ">=" : "<"} ${pct(args.minPrecision)}` +
        `${!ok && !args.precisionHard ? " (tripwire — recall is the release gate)" : ""}`,
    );
    if (!ok && args.precisionHard) precisionFailed = true;
  }

  process.exit(recallPassed && !precisionFailed ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(2);
});
