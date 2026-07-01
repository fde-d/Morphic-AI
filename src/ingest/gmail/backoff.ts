import { GmailRateLimitError } from "./errors.js";

// Retry a Gmail call on rate limits / transient errors with exponential backoff
// + jitter (design failure mode 6: a rate-limited poll must back off and recover,
// not silently miss mail). Only GmailRateLimitError is retried — auth errors and
// history gaps are not transient and must propagate immediately so callers can
// reconnect or resync. `sleep` is injectable so tests run without real delays.

export interface RetryOptions {
  retries?: number;
  baseMs?: number;
  maxMs?: number;
  sleep?: (ms: number) => Promise<void>;
  // Deterministic jitter source in [0,1); defaults to Math.random.
  random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const retries = options.retries ?? 4;
  const baseMs = options.baseMs ?? 500;
  const maxMs = options.maxMs ?? 30_000;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof GmailRateLimitError) || attempt >= retries) throw err;
      const wait = err.retryAfterMs ?? backoffDelay(attempt, baseMs, maxMs, random);
      await sleep(wait);
      attempt += 1;
    }
  }
}

// Exponential backoff (base * 2^attempt) capped at maxMs, with full jitter so
// many clients don't retry in lockstep.
export function backoffDelay(attempt: number, baseMs: number, maxMs: number, random: () => number): number {
  const exp = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(exp * random());
}
