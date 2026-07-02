import { createGmailApi } from "../ingest/gmail/auth.js";
import { GmailIngest } from "../ingest/gmail/gmail-ingest.js";
import { ClaudeClassifier } from "../classify/claude-classifier.js";
import { MockClassifier } from "../classify/mock-classifier.js";
import { ResilientClassifier } from "../classify/resilient-classifier.js";
import { JsonFileSpineStore } from "../spine/store.js";
import type { SyncDeps } from "./sync.js";

// Where the classified spine lives on disk (gitignored). Single-user v1.
export const SPINE_PATH = "data/spine.json";

// Wire the real pipeline from env: Gmail ingest + a classifier + the file store.
// CLASSIFIER=mock swaps in the keyless heuristic so you can watch real mail flow
// through the queue without spending Anthropic tokens. The default is Claude
// wrapped in the degraded-mode policy (locked decision 5): LLM errors and
// budget exhaustion fall back to the heuristic instead of failing the sync.
export function buildDeps(storePath: string = SPINE_PATH): SyncDeps & { store: JsonFileSpineStore } {
  const ingest = new GmailIngest(createGmailApi());
  const classifier =
    process.env.CLASSIFIER === "mock"
      ? new MockClassifier()
      : new ResilientClassifier(new ClaudeClassifier(), new MockClassifier(), {
          budget: intFrom(process.env.CLASSIFY_BUDGET, 300),
        });
  const store = new JsonFileSpineStore(storePath);
  return { ingest, classifier, store };
}

function intFrom(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
