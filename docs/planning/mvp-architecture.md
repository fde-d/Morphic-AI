# Morphic MVP Architecture

Status: IMPLEMENTED AND VERIFIED on 2026-07-13, with the Composio-only live
connector decision updated on 2026-07-16. This is the source of truth for the
connector-neutral MVP. It overrides older MVP sequencing or connector choices
where they conflict. Historical implementation notes remain useful evidence,
but they do not define the current MVP.

## Decision 1: connector-agnostic MVP

Founder decision, updated 2026-07-16: Morphic must prove its core product loop
without depending on a specific vendor or use case. **Composio is the only
supported authentication and transport layer for real connected apps.** Gmail,
HubSpot, and every other live app must use the same managed path; Morphic does
not maintain native vendor OAuth, API-key, private-token, SDK, or REST clients.

### What connector-agnostic means

- The core receives data and capabilities only through a versioned connector
  contract.
- Vendor identifiers, objects, fields, taxonomies, and actions are declared by
  a manifest instead of being hardcoded into the spine, compiler, or UI.
- The canonical item model, enrichment layer, elicitation flow, AppSpec
  compiler, renderer, and action runtime do not import vendor client code.
- The MVP demo uses a lightweight fixture/import adapter with deterministic
  sample data and mock safe actions. This proves the product loop without live
  vendor credentials.
- Real apps can be added, synced, selected, and disconnected through Composio
  without changing the core contracts or the default credential-free demo.
- Composio is the sole live connector transport. Its hosted
  Connect Links manage user authentication, while narrowly scoped Sessions
  expose only allowlisted read tools and a private MCP endpoint. Morphic keeps
  deterministic sync, normalization, judgment, and safety policy server-side.

### MVP product loop

1. Load a manifest plus data through the fixture/import connector.
2. Inspect the available object, field, taxonomy, and action capabilities.
3. Capture the user's desired workflow through bounded elicitation or a
   structured request.
4. Compile those answers into a schema-valid, versioned `AppSpec`.
5. Render the persistent workspace from trusted UI components.
6. Preview and execute only registered mock safe actions, recording an audit
   result.
7. Revise the saved intent and deterministically recompile the workspace.

### Core contracts

| Contract | Responsibility | Must not contain |
|---|---|---|
| `ConnectorAdapter` | Read records, expose cursors, and execute registered capabilities | Product-specific UI or workflow policy |
| `CapabilityManifest` | Declare objects, fields, taxonomy, questions, and safe actions | Executable arbitrary code |
| `Item<TPayload>` | Store canonical identity, source references, neutral fields, and typed payload | Hardcoded Gmail or HubSpot semantics |
| `AppSpec` | Persist the compiled application, views, navigation, and allowed actions | Vendor API calls or generated component code |
| `ActionDefinition` | Validate, preview, authorize, and execute one declared action | Undeclared or destructive writes |

### MVP proof bar

The connector-agnostic MVP is complete when:

- It runs end to end without a Composio key or vendor credentials.
- The fixture/import adapter can be replaced by a second contract fixture with
  materially different objects and fields without modifying the spine,
  compiler, renderer, or action runtime.
- Both fixtures produce schema-valid workspaces from the same product flow.
- Evidence, confidence, validation, action preview, and audit behavior remain
  visible in the generated workspace.
- Automated checks fail when a fixture or manifest attempts to bypass a core
  contract.

### Implementation map

- `src/mvp/types.ts` — versioned intent, judgment, AppSpec, workspace, preview,
  and audit contracts.
- `src/mvp/connector.ts` — the connector adapter boundary and safe fixture
  executor.
- `src/mvp/fixtures.ts` — two credential-free fixtures with different objects,
  fields, taxonomies, and actions.
- `src/mvp/composio-connectors.ts` — managed hosted authorization, scoped
  Composio Sessions/MCP endpoints, allowlisted reads, and bounded normalization
  for the initial managed app recipes.
- `src/mvp/compiler.ts` — deterministic structured-intent to AppSpec compiler.
- `src/mvp/runtime.ts` — workspace lifecycle, source switching, reset, action
  preview, execution, and audit history.
- `src/mvp/view.ts` — connector-neutral filtering, grouping, and ordering.
- `src/server/server.ts` — authenticated `/api/mvp/*` routes.
- `src/ui/App.tsx` — desktop-first responsive workspace builder and trusted
  runtime UI built from shadcn/ui primitives.
- `src/mvp/runtime.test.ts`, `src/server/server.test.ts`, and
  `src/ui/App.test.tsx` — conformance, API, and interaction proof.

### Explicitly deferred

- Choosing a primary production connector or vertical use case.
- Vendor-specific positioning as an MVP requirement.
- Production vendor writes, multi-source aggregation inside one AppSpec,
  multiple accounts per managed recipe, durable local session metadata, and a
  fully dynamic connector marketplace. Composio's broader toolkit catalog can
  be surfaced only after each toolkit has a tested Morphic normalization recipe.
- Arbitrary code generation, microservices, and connector-specific UI forks.

## Consequences for the existing plan

- `product.md` continues to define the long-term FDE product thesis, but named
  connector sequencing in that document is superseded for the MVP.
- `fde-engine.md` remains implementation history and the engine backlog; its
  direct-connector implementation decisions are superseded.
- `design.md` is a Gmail reference-app plan, not the current MVP plan.
- `yc-product-architecture.md` is a positioning exploration. Its HubSpot wedge
  is not the current MVP architecture decision.
- Existing domain fixtures may remain regression coverage where practical, but
  they are not supported connection paths or neutral-MVP readiness gates.

## Decisions resolved by the MVP build

- **Input:** bundled contract fixtures are the v0 input. JSON/CSV and generic API
  adapters remain compatible follow-ons, not MVP requirements.
- **Workflow:** the neutral demo proves an evidence-backed operating queue: find
  work needing attention, understand why, preview a safe action, confirm it, and
  inspect the audit result.
- **Elicitation:** v0 uses a structured operating goal plus focus/layout choices.
  Adaptive interview follow-ups are post-MVP.
- **Validation:** two-fixture conformance, API tests, UI interaction tests,
  typecheck, production build, readiness checks, and live desktop/mobile browser
  QA are the MVP gates. Manual FDE interviews and vendor corpora are post-MVP.
