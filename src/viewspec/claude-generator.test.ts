import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { ClaudeGenerator } from "./claude-generator.js";
import type { ViewSpecGenerator } from "./generator.js";
import type { ViewSpec } from "./types.js";

// The LLM-boundary branches the design doc calls out (failure mode 4), plus
// response-shape edges: valid output passes the zod gate, malformed output
// falls back, "not a view request" maps to null, a response with no tool_use
// block falls back, and an API error degrades to the fallback.

const VALID_INPUT = {
  understood: true,
  title: "Deadlines this week",
  layout: "calendar",
  groupBy: "dueDate",
  filter: { hasDueDate: true },
  sort: { field: "dueDate", direction: "asc" },
};

const OVERDUE_INPUT = {
  ...VALID_INPUT,
  title: "Overdue",
  filter: { hasDueDate: true, overdue: true },
};

// A fake Anthropic client that returns a canned tool_use block (or throws).
function fakeClient(result: { input?: unknown; noToolUse?: boolean; error?: Error }): Anthropic {
  return {
    messages: {
      create: async () => {
        if (result.error) throw result.error;
        if (result.noToolUse) return { content: [{ type: "text", text: "hi" }] };
        return { content: [{ type: "tool_use", id: "t1", name: "render_view", input: result.input }] };
      },
    },
  } as unknown as Anthropic;
}

// A fallback generator whose output is distinguishable from the LLM's.
const FALLBACK_SPEC: ViewSpec = {
  title: "Fallback view",
  layout: "list",
  filter: {},
  groupBy: "none",
  sort: { field: "receivedAt", direction: "desc" },
};
const fallback: ViewSpecGenerator = {
  generate: async () => FALLBACK_SPEC,
};

describe("ClaudeGenerator", () => {
  it("parses a valid tool result into a ViewSpec", async () => {
    const gen = new ClaudeGenerator({ client: fakeClient({ input: VALID_INPUT }), fallback });
    const spec = await gen.generate("deadlines this week as a calendar");
    expect(spec).not.toBeNull();
    expect(spec!.title).toBe("Deadlines this week");
    expect(spec!.layout).toBe("calendar");
    // The control field never leaks into the spec.
    expect("understood" in spec!).toBe(false);
  });

  it("falls back when the model returns a malformed spec", async () => {
    const gen = new ClaudeGenerator({
      client: fakeClient({ input: { understood: true, layout: "hologram", title: "" } }),
      fallback,
    });
    expect(await gen.generate("show as calendar")).toBe(FALLBACK_SPEC);
  });

  it("returns null when the model says the instruction is not a view request", async () => {
    const gen = new ClaudeGenerator({
      client: fakeClient({ input: { ...VALID_INPUT, understood: false } }),
      fallback,
    });
    expect(await gen.generate("what is the meaning of life")).toBeNull();
  });

  it("treats a missing 'understood' field as understood and parses the spec", async () => {
    const { understood: _u, ...noControl } = VALID_INPUT;
    const gen = new ClaudeGenerator({ client: fakeClient({ input: noControl }), fallback });
    const spec = await gen.generate("deadlines this week as a calendar");
    expect(spec).not.toBeNull();
    expect(spec!.layout).toBe("calendar");
  });

  it("keeps the overdue filter from a valid tool result", async () => {
    const gen = new ClaudeGenerator({ client: fakeClient({ input: OVERDUE_INPUT }), fallback });
    const spec = await gen.generate("what's overdue");
    expect(spec?.filter.overdue).toBe(true);
  });

  it("falls back when the tool input is not an object", async () => {
    const gen = new ClaudeGenerator({ client: fakeClient({ input: "not an object" }), fallback });
    expect(await gen.generate("show as calendar")).toBe(FALLBACK_SPEC);
  });

  it("falls back when the response has no tool_use block", async () => {
    const gen = new ClaudeGenerator({ client: fakeClient({ noToolUse: true }), fallback });
    expect(await gen.generate("show as calendar")).toBe(FALLBACK_SPEC);
  });

  it("falls back when the API call throws", async () => {
    const gen = new ClaudeGenerator({
      client: fakeClient({ error: new Error("network down") }),
      fallback,
    });
    expect(await gen.generate("show as calendar")).toBe(FALLBACK_SPEC);
  });
});
