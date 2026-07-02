import { CONFIDENCE_HIGH } from "../spine/types.js";
import type { Classification } from "../spine/types.js";
import type { RawMessage } from "../ingest/types.js";
import type { Classifier } from "./types.js";

// ============================================================================
// Degraded mode + cost ceiling for the real classifier (locked decision 5).
//
// Two failure shapes this absorbs:
//   1. The LLM errors (API down, rate limited past backoff, malformed output).
//      Recall-first: a classifier failure must never fail the sync or drop the
//      email — the message still flows into the spine with a heuristic verdict.
//   2. Cost runaway. LLM calls are budgeted per rolling window; past the
//      ceiling, classification degrades to the heuristic until the window
//      rolls over instead of spending without bound.
//
// Degraded verdicts are clamped BELOW the high-confidence band on purpose:
// they must read "Not sure — tap to check" in the queue (T9 trust) and must
// never trigger a high-confidence instant push (T8).
// ============================================================================

export interface ResilientOptions {
  // Max primary (LLM) calls per window. 0 disables the ceiling.
  budget?: number;
  windowMs?: number;
  now?: () => number; // injectable clock for tests
}

const DEFAULT_BUDGET = 300; // LLM calls...
const DEFAULT_WINDOW_MS = 60 * 60 * 1000; // ...per hour

export class ResilientClassifier implements Classifier {
  private readonly budget: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private windowStart = 0;
  private callsInWindow = 0;
  private degradedLogged = false;

  constructor(
    private readonly primary: Classifier,
    private readonly fallback: Classifier,
    opts: ResilientOptions = {},
  ) {
    this.budget = opts.budget ?? DEFAULT_BUDGET;
    this.windowMs = opts.windowMs ?? DEFAULT_WINDOW_MS;
    this.now = opts.now ?? Date.now;
  }

  async classify(msg: RawMessage): Promise<Classification> {
    if (!this.takeBudget()) {
      this.logDegraded(`LLM budget (${this.budget}/window) exhausted`);
      return this.degraded(msg);
    }
    try {
      const verdict = await this.primary.classify(msg);
      this.degradedLogged = false; // healthy again — re-arm the log
      return verdict;
    } catch (err) {
      this.logDegraded(`classifier error: ${err instanceof Error ? err.message : String(err)}`);
      return this.degraded(msg);
    }
  }

  // Heuristic verdict, capped below the high band so it can't buzz the user
  // (T8 pushes high-band only) and always invites verification in the UI.
  private async degraded(msg: RawMessage): Promise<Classification> {
    const verdict = await this.fallback.classify(msg);
    return {
      ...verdict,
      confidence: Math.min(verdict.confidence, CONFIDENCE_HIGH - 0.01),
    };
  }

  // Rolling-window counter. Returns whether a primary call is allowed.
  private takeBudget(): boolean {
    if (this.budget <= 0) return true; // ceiling disabled
    const t = this.now();
    if (t - this.windowStart >= this.windowMs) {
      this.windowStart = t;
      this.callsInWindow = 0;
    }
    if (this.callsInWindow >= this.budget) return false;
    this.callsInWindow += 1;
    return true;
  }

  // Log the first degradation per healthy period, not one line per email.
  private logDegraded(reason: string): void {
    if (this.degradedLogged) return;
    this.degradedLogged = true;
    console.warn(`classify degraded to heuristic — ${reason}`);
  }
}
