import Anthropic from "@anthropic-ai/sdk";
import { ViewSpec } from "./types.js";
import type { ViewSpecGenerator } from "./generator.js";
import { MockGenerator } from "./mock-generator.js";

// The real T6 generator: an LLM maps a free-form instruction onto the fixed
// view-spec schema. Invoked ONLY when the user changes their instruction (design
// locked decision: spec is generated on change, cached, re-applied to new mail).
// Using a smaller model + forced tool keeps this cheap and the output parseable.
const DEFAULT_MODEL = "claude-haiku-4-5-20251001";

const SYSTEM = `You reshape ONE user's email inbox into a view. You are given a
short natural-language instruction and must express it as a view over a fixed
data model of already-classified emails. You do NOT write code — you only choose
layout, filter, grouping, and sort from the allowed schema.

Each email has: actionClass (needs_reply | needs_action | fyi | ignore),
actionType (reply | deadline | form | rsvp | other | null), confidence band
(high | medium | low), a sender importance (high | normal | low), and an optional
due date.

Rules:
- Default scope is the action queue (needs_reply + needs_action). Only widen to
  fyi/ignore if the user clearly asks for "everything" / "all mail".
- "overdue" / "past due" means emails with a due date before now. Set
  filter.overdue=true, filter.hasDueDate=true, and sort by dueDate ascending.
- "deadline"/"due" in user speech means emails that HAVE a due date —
  a form due Friday IS a deadline to the user. Set filter.hasDueDate=true and
  sort by dueDate ascending. Use filter.actionTypes=["deadline"] only when the
  user explicitly asks for the deadline action-type category itself.
- Pick the layout that best fits: list (default), board (grouped columns),
  calendar (by due date), table (dense/scannable).
- Prefer a groupBy that matches the ask; use "none" if a flat list is best.
- Give the view a short, human title reflecting the instruction.
- If the instruction is not about reshaping the inbox (chit-chat, unrelated),
  set understood=false and leave the rest at defaults.`;

// The tool input schema mirrors ViewSpec (types.ts). zod is still the final gate
// after the model returns — this schema just steers it.
const TOOL = {
  name: "render_view",
  description: "Render the user's inbox as a view over the classified email spine.",
  input_schema: {
    type: "object" as const,
    properties: {
      understood: {
        type: "boolean",
        description: "false if the instruction is not a request to reshape the inbox",
      },
      title: { type: "string", description: "Short human label for the view, max ~60 chars" },
      layout: { type: "string", enum: ["list", "board", "calendar", "table"] },
      groupBy: {
        type: "string",
        enum: ["none", "actionClass", "actionType", "senderImportance", "band", "dueDate"],
      },
      filter: {
        type: "object",
        properties: {
          classes: {
            type: "array",
            items: { type: "string", enum: ["needs_reply", "needs_action", "fyi", "ignore"] },
          },
          actionTypes: {
            type: "array",
            items: { type: ["string", "null"], enum: ["reply", "deadline", "form", "rsvp", "other", null] },
          },
          importance: { type: "array", items: { type: "string", enum: ["high", "normal", "low"] } },
          bands: { type: "array", items: { type: "string", enum: ["high", "medium", "low"] } },
          hasDueDate: { type: "boolean" },
          dueWithinDays: { type: "number", minimum: 0, maximum: 365 },
          overdue: { type: "boolean" },
        },
      },
      sort: {
        type: "object",
        properties: {
          field: { type: "string", enum: ["dueDate", "receivedAt", "confidence", "sender"] },
          direction: { type: "string", enum: ["asc", "desc"] },
        },
        required: ["field", "direction"],
      },
    },
    required: ["understood", "title", "layout", "groupBy", "filter", "sort"],
  },
};

export interface ClaudeGeneratorOptions {
  apiKey?: string;
  model?: string;
  client?: Anthropic;
  // Offline fallback when the LLM errors. Defaults to the deterministic mock so
  // a network blip still reshapes common instructions instead of dropping them.
  fallback?: ViewSpecGenerator;
}

export class ClaudeGenerator implements ViewSpecGenerator {
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly fallback: ViewSpecGenerator;

  constructor(opts: ClaudeGeneratorOptions = {}) {
    this.model = opts.model ?? DEFAULT_MODEL;
    this.client =
      opts.client ?? new Anthropic({ apiKey: opts.apiKey ?? process.env.ANTHROPIC_API_KEY });
    this.fallback = opts.fallback ?? new MockGenerator();
  }

  async generate(instruction: string): Promise<ViewSpec | null> {
    let input: unknown;
    try {
      const res = await this.client.messages.create({
        model: this.model,
        max_tokens: 512,
        system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: "render_view" },
        messages: [{ role: "user", content: instruction }],
      });
      const toolUse = res.content.find((b) => b.type === "tool_use");
      if (!toolUse || toolUse.type !== "tool_use") {
        return this.fallback.generate(instruction);
      }
      input = toolUse.input;
    } catch {
      // Network / API failure — degrade to the keyless generator.
      return this.fallback.generate(instruction);
    }

    const raw = input as { understood?: boolean };
    // The model itself signals "this wasn't a view request" — honor it as the
    // null (keep-current-view) path rather than forcing a nonsense view.
    if (raw.understood === false) return null;

    const parsed = ViewSpec.safeParse(stripControlFields(input));
    // A malformed spec never reaches the renderer; fall back instead of throwing
    // into the request handler.
    return parsed.success ? parsed.data : this.fallback.generate(instruction);
  }
}

// Drop control-only fields the tool exposes that aren't part of ViewSpec.
function stripControlFields(input: unknown): unknown {
  if (input && typeof input === "object") {
    const { understood: _u, ...rest } = input as Record<string, unknown>;
    return rest;
  }
  return input;
}
