import { google } from "googleapis";
import { GoogleGmailApi } from "./google-api.js";
import { GmailAuthError } from "./errors.js";

type OAuthClient = InstanceType<typeof google.auth.OAuth2>;

// gmail.modify (T7): read mail + change labels (archive = remove INBOX). It does
// NOT allow permanent delete or settings changes — the least scope that covers
// the write actions. Ships with heavier CASA review (design T10); re-run
// `npm run gmail:auth` after this change to mint a token with the new scope, or
// Gmail write-backs 403 (surfaced as a reconnect prompt).
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.modify"];

function readEnv() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Missing Google OAuth env. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI (see .env.example).",
    );
  }
  return { clientId, clientSecret, redirectUri, refreshToken: process.env.GOOGLE_REFRESH_TOKEN };
}

export function buildOAuthClient(): OAuthClient {
  const env = readEnv();
  const client = new google.auth.OAuth2(env.clientId, env.clientSecret, env.redirectUri);
  if (env.refreshToken) client.setCredentials({ refresh_token: env.refreshToken });
  return client;
}

// The consent URL the user visits once to grant access. access_type=offline +
// prompt=consent guarantees a refresh_token is issued.
export function consentUrl(client: OAuthClient): string {
  return client.generateAuthUrl({ access_type: "offline", prompt: "consent", scope: GMAIL_SCOPES });
}

// Exchange the one-time authorization code for a durable refresh token.
export async function exchangeCode(client: OAuthClient, code: string): Promise<string> {
  try {
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error(
        "Google returned no refresh_token. Revoke the app's access at myaccount.google.com and re-run with a fresh code.",
      );
    }
    return tokens.refresh_token;
  } catch (err) {
    if (isInvalidGrant(err)) throw new GmailAuthError("Authorization code invalid or expired — request a new one.");
    throw err;
  }
}

// Build an authenticated GmailApi ready to poll. Requires GOOGLE_REFRESH_TOKEN
// (obtained via `npm run gmail:auth`).
export function createGmailApi(): GoogleGmailApi {
  const client = buildOAuthClient();
  if (!client.credentials.refresh_token) {
    throw new GmailAuthError("No GOOGLE_REFRESH_TOKEN set — run `npm run gmail:auth` first.");
  }
  return new GoogleGmailApi(client);
}

function isInvalidGrant(err: unknown): boolean {
  const data = (err as { response?: { data?: { error?: unknown } } }).response?.data?.error;
  if (data === "invalid_grant") return true;
  return err instanceof Error && /invalid_grant/.test(err.message);
}
