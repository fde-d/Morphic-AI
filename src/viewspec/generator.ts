import type { ViewSpec } from "./types.js";

// The view-spec generator turns a natural-language instruction into a validated
// ViewSpec, or null when it can't build the requested view (design decision 4:
// keep the current view + a soft note, never a blank screen). Implementations:
//   - MockGenerator: deterministic keyword rules, keyless — powers tests, the
//     eval path, and instant client-side reshaping with no round trip.
//   - ClaudeGenerator (T6 server): the real LLM, invoked ONLY when the user
//     changes their instruction; the resulting spec is cached and re-applied.
export interface ViewSpecGenerator {
  generate(instruction: string): Promise<ViewSpec | null>;
}
