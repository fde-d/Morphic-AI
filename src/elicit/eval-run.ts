import { resolve } from "node:path";
import { evaluateGoldens, loadGoldenRows } from "./goldens.js";

interface Args {
  goldens: string;
  gate: number;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    goldens: resolve(get("--goldens") ?? "eval/elicit.goldens.jsonl"),
    gate: Number(get("--gate") ?? "0.9"),
  };
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const rows = await loadGoldenRows(args.goldens);
  const summary = evaluateGoldens(rows);

  console.log(`Elicit eval: ${summary.total} goldens (gate: ${pct(args.gate)})`);
  for (const result of summary.results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id}${result.reasons.length ? ` - ${result.reasons.join("; ")}` : ""}`);
  }
  console.log(`\n${summary.rate >= args.gate ? "PASS" : "FAIL"}: ${pct(summary.rate)} >= ${pct(args.gate)}`);
  process.exit(summary.rate >= args.gate ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(2);
});
