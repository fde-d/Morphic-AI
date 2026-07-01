import { describe, expect, it } from "vitest";
import { digestHourFrom, isDigestDue } from "./schedule.js";

// Local-time construction so the tests don't depend on the runner's timezone.
function local(hours: number, minutes = 0): Date {
  const d = new Date(2026, 6, 1); // 2026-07-01 local
  d.setHours(hours, minutes, 0, 0);
  return d;
}

describe("isDigestDue", () => {
  const HOUR = 8;

  it("not due before the digest hour", () => {
    expect(isDigestDue(undefined, local(7, 59), HOUR)).toBe(false);
  });

  it("due at/after the hour when nothing was ever sent", () => {
    expect(isDigestDue(undefined, local(8, 0), HOUR)).toBe(true);
    expect(isDigestDue(undefined, local(23, 30), HOUR)).toBe(true);
  });

  it("not due again after today's digest already went out", () => {
    const sentToday = local(8, 1).toISOString();
    expect(isDigestDue(sentToday, local(12, 0), HOUR)).toBe(false);
  });

  it("due when the last send was yesterday", () => {
    const yesterday = new Date(local(9, 0).getTime() - 24 * 60 * 60 * 1000).toISOString();
    expect(isDigestDue(yesterday, local(8, 30), HOUR)).toBe(true);
  });

  it("a send from before today's hour (server was down at 8am) still triggers", () => {
    const earlyToday = local(3, 0).toISOString();
    expect(isDigestDue(earlyToday, local(10, 0), HOUR)).toBe(true);
  });

  it("garbage lastSentAt is treated as never-sent, not silenced forever", () => {
    expect(isDigestDue("not-a-date", local(9, 0), HOUR)).toBe(true);
  });
});

describe("digestHourFrom", () => {
  it("reads DIGEST_HOUR", () => {
    expect(digestHourFrom({ DIGEST_HOUR: "19" } as NodeJS.ProcessEnv)).toBe(19);
    expect(digestHourFrom({ DIGEST_HOUR: "0" } as NodeJS.ProcessEnv)).toBe(0);
  });

  it("falls back to 8 for missing or invalid values", () => {
    expect(digestHourFrom({} as NodeJS.ProcessEnv)).toBe(8);
    expect(digestHourFrom({ DIGEST_HOUR: "banana" } as NodeJS.ProcessEnv)).toBe(8);
    expect(digestHourFrom({ DIGEST_HOUR: "24" } as NodeJS.ProcessEnv)).toBe(8);
    expect(digestHourFrom({ DIGEST_HOUR: "-1" } as NodeJS.ProcessEnv)).toBe(8);
  });
});
