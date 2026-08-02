import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MockClassifier } from "../classify/mock-classifier.js";
import { ClaudeClassifier } from "../classify/claude-classifier.js";
import { applyRules, resolveTaxonomy, type ResolvedTaxonomy } from "../classify/taxonomy.js";
import type { Classifier } from "../classify/types.js";
import { hubspotCodeBinding } from "../connectors/hubspot/manifest-binding.js";
import { loadDotEnv } from "../env.js";
import hubspotManifestJson from "../manifest/examples/hubspot.manifest.json" with { type: "json" };
import { validateManifest } from "../manifest/load.js";
import { Classification } from "../spine/types.js";
import { loadCorpus } from "./corpus.js";
import { loadHubSpotCorpus } from "./hubspot-corpus.js";
import { computeMetrics, type EvalCase } from "./metrics.js";

// Offline eval harness. Message-shaped corpora use the selected classifier;
// HubSpot-shaped corpora exercise only local manifest rules and fixtures.
interface Args {
  mock: boolean;
  corpora: string[];
  vendor: string | null;
  gate: number;
  now: Date;
  minPrecision: number;
  precisionHard: boolean;
}

function parseArgs(argv: string[], here: string): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const getAll = (flag: string): string[] => {
    const values: string[] = [];
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === flag && argv[i + 1]) values.push(argv[i + 1]!);
    }
    return values;
  };

  const vendor = get("--vendor") ?? null;
  const supplied = getAll("--corpus");
  const defaultCorpus =
    vendor === "hubspot" ? "../../eval/hubspot.seed.jsonl" : "../../eval/corpus.seed.jsonl";
  const now = new Date(get("--now") ?? "2026-07-08T00:00:00.000Z");
  if (Number.isNaN(now.getTime())) {
    console.error("Invalid --now value. Use an ISO timestamp.");
    process.exit(2);
  }

  return {
    mock: argv.includes("--mock"),
    corpora:
      supplied.length > 0
        ? supplied.map((path) => resolve(path))
        : [resolve(here, defaultCorpus)],
    vendor,
    gate: Number(get("--gate") ?? "0.95"),
    now,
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

interface EvalRun {
  cases: EvalCase[];
  label: string;
  positiveLabelsByVendor: ReadonlyMap<string, ReadonlySet<string>>;
}

async function runMessageEval(args: Args): Promise<EvalRun> {
  const { classifier, label } = pickClassifier(args.mock);
  const corpus = (await Promise.all(args.corpora.map((path) => loadCorpus(path)))).flat();
  const filtered = args.vendor ? corpus.filter((entry) => entry.vendorId === args.vendor) : corpus;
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
  return { cases, label, positiveLabelsByVendor: new Map() };
}

async function runHubSpotEval(args: Args): Promise<EvalRun> {
  if (!args.mock) {
    console.error("HubSpot eval is an offline manifest-rule path. Use --vendor hubspot --mock.");
    process.exit(2);
  }
  const manifest = validateManifest(hubspotManifestJson, { codeBinding: hubspotCodeBinding() });
  const taxonomy = resolveTaxonomy(manifest);
  const corpus = (await Promise.all(args.corpora.map((path) => loadHubSpotCorpus(path)))).flat();
  const cases: EvalCase[] = corpus.map((entry) => {
    const c = applyRules(taxonomy.rules, entry.item, { now: args.now }) ?? fyiVerdict(entry.item);
    return {
      id: entry.item.id,
      vendorId: "hubspot",
      predicted: c.actionClass,
      actual: entry.label,
    };
  });
  return {
    cases,
    label: `hubspot rules (offline, now=${args.now.toISOString()})`,
    positiveLabelsByVendor: new Map([["hubspot", positiveLabelsFor(taxonomy)]]),
  };
}

async function main(): Promise<void> {
  loadDotEnv();
  const here = dirname(fileURLToPath(import.meta.url));
  const args = parseArgs(process.argv.slice(2), here);
  const result = args.vendor === "hubspot" ? await runHubSpotEval(args) : await runMessageEval(args);

  if (result.cases.length === 0) {
    console.error(
      args.vendor
        ? `No rows for vendor "${args.vendor}" in ${args.corpora.join(", ")}.`
        : `Corpus ${args.corpora.join(", ")} is empty - add labeled rows first.`,
    );
    process.exit(2);
  }

  const groups = vendorGroups(result.cases);
  console.log(
    `Eval: ${result.label} over ${result.cases.length} items across ${groups.size} vendor(s) ` +
      `(gate: per-vendor recall >= ${pct(args.gate)})\n`,
  );

  let recallPassed = true;
  let precisionFailed = false;
  for (const [vendorId, vendorCases] of groups) {
    const m = computeMetrics(vendorCases, {
      positiveLabels: result.positiveLabelsByVendor.get(vendorId),
    });
    console.log(`[${vendorId}] ${vendorCases.length} items`);
    console.log(`  recall (action required) : ${pct(m.recall)}   <- gate`);
    console.log(`  precision                : ${pct(m.precision)}`);
    console.log(`  f1                       : ${pct(m.f1)}`);
    console.log(`  class accuracy           : ${pct(m.classAccuracy)}`);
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

function positiveLabelsFor(taxonomy: ResolvedTaxonomy): ReadonlySet<string> {
  return new Set(
    taxonomy.labels
      .map((label) => label.name)
      .filter((name) => name !== "fyi" && name !== "ignore"),
  );
}

function fyiVerdict(item: { dueDate?: string }) {
  return Classification.parse({
    actionClass: "fyi",
    actionType: null,
    confidence: 1,
    evidence: "no offline HubSpot rule matched",
    dueDate: item.dueDate ?? null,
    senderImportance: "normal",
  });
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(2);
});
