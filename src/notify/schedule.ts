// ============================================================================
// Daily digest timing. Pure so every edge is unit-testable; the server just
// calls this once a minute. Local time on purpose — "8am" means the user's
// 8am on the machine running the server (single-user v1).
// ============================================================================

// Due when `now` has passed today's digest hour and nothing was sent since
// that moment. A garbage lastSentAt is treated as never-sent rather than
// silencing the digest forever.
export function isDigestDue(
  lastSentAt: string | undefined,
  now: Date,
  hour: number,
): boolean {
  const todaysDigest = new Date(now);
  todaysDigest.setHours(hour, 0, 0, 0);
  if (now.getTime() < todaysDigest.getTime()) return false;
  if (!lastSentAt) return true;
  const last = Date.parse(lastSentAt);
  if (Number.isNaN(last)) return true;
  return last < todaysDigest.getTime();
}

// Digest hour from env: integer 0-23, default 8 (breakfast triage). Anything
// unparsable falls back to the default rather than crashing the server.
export function digestHourFrom(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number.parseInt(env.DIGEST_HOUR ?? "", 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 8;
}
