// Typed failures the poller must react to differently (design failure modes 3 + 6).
// Keeping them distinct lets GmailIngest resync on a history gap, back off on a
// rate limit, and surface a reconnect prompt on auth loss — never a silent stall.

// Token expired or revoked. Callers must prompt the user to reconnect Gmail
// rather than showing stale data (failure mode 3).
export class GmailAuthError extends Error {
  constructor(message = "Gmail authorization expired or revoked") {
    super(message);
    this.name = "GmailAuthError";
  }
}

// Gmail rate limit (HTTP 429) or a transient 5xx. Retryable with backoff.
export class GmailRateLimitError extends Error {
  constructor(
    message = "Gmail rate limit",
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "GmailRateLimitError";
  }
}

// The stored historyId is too old (HTTP 404 from history.list). The only safe
// recovery is a full resync (failure mode: history gap → full resync).
export class GmailHistoryGapError extends Error {
  constructor(message = "Gmail history gap; full resync required") {
    super(message);
    this.name = "GmailHistoryGapError";
  }
}
