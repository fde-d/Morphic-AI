import type { RawMessage } from "../ingest/types.js";
import type { Classification } from "../spine/types.js";

// The classifier turns a raw message (with transient body + thread context) into
// a body-free Classification. Implementations: ClaudeClassifier (real, T3) and
// MockClassifier (deterministic, for tests + keyless eval).
export interface Classifier {
  classify(msg: RawMessage): Promise<Classification>;
}
