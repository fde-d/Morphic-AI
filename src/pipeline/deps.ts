import { MockClassifier } from "../classify/mock-classifier.js";
import { JsonFileSpineStore } from "../spine/store.js";
import { MockIngest } from "../ingest/mock.js";
import type { SyncDeps } from "./sync.js";

// Where the classified spine lives on disk (gitignored). Single-user v1.
export const SPINE_PATH = "data/spine.json";

export function storePathFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  return env.MORPHIC_SPINE_PATH?.trim() || SPINE_PATH;
}

// Local fixture wiring. Real sources enter the MVP only through Composio.
export function buildOfflineDeps(
  storePath: string = storePathFromEnv(),
): SyncDeps & { store: JsonFileSpineStore } {
  return {
    ingest: new MockIngest([]),
    classifier: new MockClassifier(),
    store: new JsonFileSpineStore(storePath),
  };
}
