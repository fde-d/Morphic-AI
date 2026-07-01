import { buildOAuthClient } from "../ingest/gmail/auth.js";
import { GoogleGmailWriter } from "../ingest/gmail/gmail-writer.js";
import { MockWriter } from "./writer.js";
import type { GmailWriter } from "./writer.js";

// Pick the Gmail writer from the environment, mirroring buildDeps/buildGenerator.
// The real writer needs a refresh token; without one (or with ACTIONS=mock) we
// use the recording MockWriter so done/archive become no-ops instead of failing
// — safe for local dogfooding and CI. Snooze never touches the writer either way.
export function buildWriter(env: NodeJS.ProcessEnv = process.env): GmailWriter {
  const useMock = env.ACTIONS === "mock" || !env.GOOGLE_REFRESH_TOKEN;
  return useMock ? new MockWriter() : new GoogleGmailWriter(buildOAuthClient());
}
