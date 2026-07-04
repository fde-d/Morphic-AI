// Typed failures for the HubSpot connector, mirroring the Gmail set
// (src/ingest/gmail/errors.ts). Spike finding: every vendor needs exactly this
// pair (auth-loss vs retryable), so E2 should lift them into an engine-level
// ConnectorAuthError / ConnectorRateLimitError instead of a per-vendor copy.

// Token invalid, expired, or missing scopes. Callers must surface a reconnect
// prompt, never show stale data silently.
export class HubSpotAuthError extends Error {
  constructor(message = "HubSpot authorization invalid or expired") {
    super(message);
    this.name = "HubSpotAuthError";
  }
}

// HubSpot rate limit (HTTP 429) or transient 5xx. Retryable with backoff.
// HubSpot private apps: 190 requests / 10s burst — easy to hit when pulling
// five object types, so the client retries these with jittered backoff.
export class HubSpotRateLimitError extends Error {
  constructor(
    message = "HubSpot rate limit",
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "HubSpotRateLimitError";
  }
}
