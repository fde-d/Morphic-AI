// Typed failures for the HubSpot connector, mirroring the Gmail set
// (src/ingest/gmail/errors.ts). Spike finding: every vendor needs exactly this
// pair (auth-loss vs retryable), so E2 should lift them into an engine-level
// ConnectorAuthError / ConnectorRateLimitError instead of a per-vendor copy.

// Historical fixture error used by mapping and backoff regression tests.
export class HubSpotAuthError extends Error {
  constructor(message = "HubSpot authorization invalid or expired") {
    super(message);
    this.name = "HubSpotAuthError";
  }
}

// Historical rate-limit shape used by offline backoff regression tests.
export class HubSpotRateLimitError extends Error {
  constructor(
    message = "HubSpot rate limit",
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "HubSpotRateLimitError";
  }
}
