import { ClaudeGenerator } from "./claude-generator.js";
import { MockGenerator } from "./mock-generator.js";
import type { ViewSpecGenerator } from "./generator.js";

// Pick the view-spec generator from the environment, mirroring buildDeps'
// classifier choice. Claude by default; the keyless mock when there's no API
// key or CLASSIFIER=mock is set, so the endpoint still reshapes common
// instructions offline (and CI/tests never need a key). The ClaudeGenerator
// itself falls back to the mock per-request on an API error.
export function buildGenerator(env: NodeJS.ProcessEnv = process.env): ViewSpecGenerator {
  const useMock = env.CLASSIFIER === "mock" || !env.ANTHROPIC_API_KEY;
  return useMock ? new MockGenerator() : new ClaudeGenerator({ apiKey: env.ANTHROPIC_API_KEY });
}
