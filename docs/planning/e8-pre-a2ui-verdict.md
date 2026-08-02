# E8-pre A2UI Verdict

Status: done 2026-07-08. This decides the rendering-standard question before
E8 app-shell work starts. It does not start `src/elicit/` and does not replace
the five-session gate.

## Sources Checked

- CopilotKit generative UI overview:
  <https://docs.copilotkit.ai/concepts/generative-ui-overview>
- CopilotKit AG-UI protocol docs:
  <https://docs.copilotkit.ai/agentic-protocols/ag-ui>
- Vercel AI SDK generative UI docs:
  <https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces>

Google/Bing search pages blocked automated browsing with challenges, so the
decision is based on directly loaded docs above.

## What The Standards Actually Cover

CopilotKit positions generative UI as a set of primitives:

- Components as tools: agent chooses a React component and passes typed props.
- Tool rendering: custom UI around backend tool calls.
- State rendering: UI re-renders from streamed agent state.
- A2UI: agent emits a declarative schema composed against a registered catalog.
- MCP Apps: sandboxed UI shipped by a server.

AG-UI is the protocol layer: event-based frontend/agent communication, shared
state, frontend tool calls, and streaming UI updates.

Vercel AI SDK's generative UI pattern is tool-call-first: define a tool, stream
messages, then map tool result parts to React components.

## Morphic Fit

Morphic's v0 surface is not a chat transcript that occasionally renders a tool
card. It is a persistent app compiled from a validated app-spec:

- `AppSpec.views[]` extends the existing `ViewSpec` contract.
- `actions` are registered safe writes from the vendor manifest.
- Invalid specs fall back to a vendor default app.
- The shell must feel like a judgment console, not generated dashboard confetti.

That maps closest to **A2UI fixed schema / catalog composition**, not dynamic
schema and not MCP-hosted UI.

## Verdict

**Wrap the idea, do not adopt the runtime for v0.**

Build Morphic's app shell around the local `AppSpec` + `ViewSpec` schema, but
keep the boundary intentionally A2UI-shaped:

- app-spec is declarative and versioned (`specVersion`).
- renderer consumes a catalog of local components: list, board, table, item card,
  empty state, safe-action buttons, evidence/confidence line.
- compiler emits schema-validated data only, never arbitrary component code.
- per-view validation is allowed; one bad view should not blank the app.
- a future AG-UI/A2UI adapter can translate a valid Morphic app-spec into an
  external protocol if the ecosystem hardens.

Do not adopt CopilotKit/Vercel runtime in v0 because:

- Morphic already has React, shadcn/ui, ViewSpec validation, and vendor manifest
  contracts in-tree.
- The v0 moat is interview + taxonomy + evidence, not agent chat components.
- Runtime adoption would pull the app shell toward chat/tool-call UX.
- MCP Apps are too open-ended for v0 trust, accessibility, brand, and safe-write
  guarantees.

## E8 Build Contract

When E8 starts, the first app-shell types should be:

```ts
type AppSpec = {
  specVersion: 1;
  title: string;
  defaultView: string;
  views: ViewSpec[];
  actions: string[];
};
```

Required behavior:

- Validate the whole spec at the zod boundary.
- Validate each view independently.
- Render valid views through the existing planner/renderer path.
- If zero views validate, render the vendor default app plus a rescue banner.
- Keep app-spec producer-neutral: interview compiler, refinement bar, or future
  external agent can all submit the same schema.

## Revisit Trigger

Re-evaluate AG-UI/A2UI adoption after either:

- E8 has a working local app shell and adapter shape is obvious, or
- a real distribution need appears for Morphic-as-headless runtime / external
  agents.

Until then, local schema-first is faster and safer.
