import { HubSpotRateLimitError } from "./errors.js";

// Generic retry with exponential backoff + full jitter. Same shape as
// src/ingest/gmail/backoff.ts but parameterized on "is this retryable" instead
// of hardcoding one error class. Spike finding: this is the version E2 should
// extract to the engine; the Gmail copy then passes
// `(e) => e instanceof GmailRateLimitError`.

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
      if (!(err instanceof HubSpotRateLimitError) || attempt >= retries) throw err;
      const wait = err.retryAfterMs ?? backoffDelay(attempt, baseMs, maxMs, random);
      await sleep(wait);
      attempt += 1;
    }
  }
}

export function backoffDelay(attempt: number, baseMs: number, maxMs: number, random: () => number): number {
  const exp = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(exp * random());
}
