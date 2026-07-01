import { createGmailApi } from "../ingest/gmail/auth.js";
import { GmailIngest } from "../ingest/gmail/gmail-ingest.js";
import { ClaudeClassifier } from "../classify/claude-classifier.js";
import { MockClassifier } from "../classify/mock-classifier.js";
import { JsonFileSpineStore } from "../spine/store.js";
import type { SyncDeps } from "./sync.js";

// Where the classified spine lives on disk (gitignored). Single-user v1.
export const SPINE_PATH = "data/spine.json";

// Wire the real pipeline from env: Gmail ingest + a classifier + the file store.
// CLASSIFIER=mock swaps in the keyless heuristic so you can watch real mail flow
// through the queue without spending Anthropic tokens; the default is Claude.
export function buildDeps(storePath: string = SPINE_PATH): SyncDeps & { store: JsonFileSpineStore } {
  const ingest = new GmailIngest(createGmailApi());
  const classifier =
    process.env.CLASSIFIER === "mock" ? new MockClassifier() : new ClaudeClassifier();
  const store = new JsonFileSpineStore(storePath);
  return { ingest, classifier, store };
}
