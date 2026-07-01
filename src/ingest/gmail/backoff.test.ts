import { describe, expect, it, vi } from "vitest";
import { backoffDelay, withRetry } from "./backoff.js";
import { GmailAuthError, GmailRateLimitError } from "./errors.js";

function recordingSleep() {
  const waits: number[] = [];
  return { sleep: async (ms: number) => void waits.push(ms), waits };
}

describe("withRetry", () => {
  it("returns immediately on success without sleeping", async () => {
    const { sleep, waits } = recordingSleep();
    const result = await withRetry(async () => 42, { sleep });
    expect(result).toBe(42);
    expect(waits).toHaveLength(0);
  });

  it("retries on rate limit then succeeds", async () => {
    const { sleep, waits } = recordingSleep();
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new GmailRateLimitError())
      .mockRejectedValueOnce(new GmailRateLimitError())
      .mockResolvedValue("ok");
    const result = await withRetry(fn, { sleep, random: () => 0.5 });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
    expect(waits).toHaveLength(2);
  });

  it("gives up after exhausting retries and rethrows", async () => {
    const { sleep } = recordingSleep();
    const fn = vi.fn().mockRejectedValue(new GmailRateLimitError());
    await expect(withRetry(fn, { retries: 2, sleep })).rejects.toBeInstanceOf(GmailRateLimitError);
    expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it("does not retry non-rate-limit errors (auth loss propagates at once)", async () => {
    const { sleep, waits } = recordingSleep();
    const fn = vi.fn().mockRejectedValue(new GmailAuthError());
    await expect(withRetry(fn, { sleep })).rejects.toBeInstanceOf(GmailAuthError);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(waits).toHaveLength(0);
  });

  it("honors an explicit retryAfterMs from the error", async () => {
    const { sleep, waits } = recordingSleep();
    const fn = vi.fn().mockRejectedValueOnce(new GmailRateLimitError("slow down", 1234)).mockResolvedValue("ok");
    await withRetry(fn, { sleep });
    expect(waits).toEqual([1234]);
  });
});

describe("backoffDelay", () => {
  it("grows exponentially and is capped by maxMs", () => {
    const full = (attempt: number) => backoffDelay(attempt, 500, 8000, () => 1);
    expect(full(0)).toBe(500);
    expect(full(1)).toBe(1000);
    expect(full(2)).toBe(2000);
    expect(full(10)).toBe(8000); // capped
  });

  it("applies jitter via the random source", () => {
    expect(backoffDelay(3, 500, 30_000, () => 0)).toBe(0);
    expect(backoffDelay(3, 500, 30_000, () => 0.5)).toBe(2000);
  });
});
