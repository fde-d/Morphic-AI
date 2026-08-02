# FDE Engine (v1 plan)

Created 2026-07-02. Status: ARCHIVED IMPLEMENTATION HISTORY.

The engine refactor and the v0.2 seeded elicitation, AppSpec evaluation, and
background-sync scaffolds shipped by 2026-07-08. Those reusable capabilities
remain; older vendor ordering and direct connection work are historical only.

**Current override (founder, updated 2026-07-16):** the MVP core is
connector-agnostic, and Composio is the sole supported authentication and
transport layer for real apps. Direct Gmail and HubSpot authentication/API
adapters are not supported paths. The neutral contract and proof bar live in
[mvp-architecture.md](mvp-architecture.md). Completed tasks below remain
implementation history; their older connector order is superseded.

**Update (2026-07-02 afternoon, founder — see [product.md](product.md)):** the
engine is now THE PRODUCT — Morphic, the AI Forward-Deployed Engineer. A new
core layer joins the stack: **elicitation** (FDE interview → app-spec), chosen
approach "Hybrid" (interview skeleton + agent follow-ups). Tasks E8-E10 below.
Everything previously locked here stands.

## What the FDE engine is

A system that receives data and capabilities through a connector contract,
turns them into trusted primitives, and renders a custom user interface on top.
The fixture/import adapter is the credential-free MVP path. Composio-managed
Sessions are the only path for optional live app data.

## Engine layers, and where each lives today

| # | Layer | Vendor-agnostic job | Today (Gmail) | Coupling to remove |
|---|-------|---------------------|---------------|--------------------|
| 1 | Connector (read) | Pull vendor objects, resumable cursor | `src/ingest/gmail/` behind the `Ingest` port (`src/ingest/types.ts`) | Port exists, but yields email-shaped `RawMessage`/`EmailMeta` |
| 2 | Enrichment | LLM turns raw primitives into typed actionable items (class, confidence, evidence, due date) | `src/classify/` (Claude + include-only prefilter + degraded mode) | Taxonomy (`needs_reply`/`needs_action`/`fyi`/`ignore`) is hardcoded email semantics |
| 3 | Data spine | Payload-free store of primitives + verdicts | `src/spine/` | `EmailMeta`/`ClassifiedEmail` are email types |
| 4 | Planner | NL instruction → JSON view-spec, cached, schema-validated | `src/viewspec/` | Filter/group/sort enums in `src/viewspec/types.ts` name spine email fields |
| 5 | Renderer | Trusted components render any valid spec | `src/ui/` (shadcn/ui: list/board/calendar/table) | Mostly neutral already; `ActionCard` assumes sender/subject |
| 6 | Connector (write) | Registry of safe vendor actions | `src/actions/` + `gmail-writer` | `ActionKind` + `LABEL_DELTA` are Gmail verbs |
| 7 | Eval | Frozen per-vendor corpus, recall gate in CI | `src/eval/` | Corpus is email-only |
| 8 | Elicitation (NEW — product.md) | FDE interview → app-spec: skeleton guarantees coverage, agent follow-ups add depth, NL bar handles refinement | Does not exist; nearest ancestor is `src/viewspec/` NL-instruction → single ViewSpec | Everything — new layer; consumes vendor manifest (fields, taxonomy, actions) and emits the app-spec defined in product.md |

The seam strategy already paid off once: the `Ingest` port let the classifier
ship before Google credentials existed. The engine extends that same pattern to
every layer.

## Locked engine decisions

1. **No primary vendor for the MVP.** The product loop must run without live
   credentials, schemas, or vendor-specific UI.
2. **Contract-first boundary.** Connectors register capabilities through the
   manifest and adapter contracts; the core consumes only those contracts.
3. **One live connection boundary.** All real apps authenticate and execute
   allowlisted reads through Composio; direct vendor clients do not return.
4. **Proof bar:** two materially different fixture manifests run through the
   same spine, compiler, renderer, and action runtime without core changes.
   Optional Composio recipes do not replace the credential-free proof bar.
5. **Own surface first.** The engine renders its own web app. Embedded vendor
   surfaces (HubSpot app cards, Zendesk Apps Framework) are distribution
   channels for later, not v1 targets.

## The vendor manifest (what a connector ships)

Each connector is a package that registers one manifest with the engine core:

- **Object types + fields** — feeds the spine schema and the planner's field
  catalog (what can be filtered/grouped/sorted).
- **Taxonomy** — classification labels + prompt template for the enrichment
  layer. Gmail: needs_reply/needs_action/fyi/ignore. HubSpot (draft):
  stalled_deal / overdue_task / unanswered_ticket / fyi.
- **Action registry** — per action: name, params, safety tier
  (read / safe-write; destructive actions do not exist in v1), executor.
  HubSpot safe writes per the vendor list: create task, add note, update deal
  stage.
- **Managed access + limits** — Composio toolkit, allowlisted tools, bounded
  arguments, normalization contract, and retry/rate-limit policy.

## Engine tasks

- [x] **E1 (P1, done 2026-07-04 — findings in spike-e1-hubspot.md)** — spike — HubSpot read-only connector on a branch: OAuth +
  pull contacts/companies/deals/tasks/tickets via the CRM API into a second
  `Ingest`-style port; render a basic dashboard. Timeboxed; throwaway allowed.
  Output is a list of the abstractions the second vendor actually forces,
  PLUS (CEO review 2026-07-02) an explicit **build-vs-adopt verdict on MCP
  servers / unified-API vendors** (Composio, Nango, Merge) for the connector
  layer, and a reuse-vs-rebuild verdict on the email-shaped spine (does
  HubSpot data fight the existing abstractions?).
- [x] **E2 (P1, done 2026-07-04)** — spine — Extract a vendor-neutral `Item` (id, vendorId,
  objectType, title, parties, timestamps, dueDate?, sourceRef) with per-vendor
  typed payloads; migrate `EmailMeta`/`ClassifiedEmail` onto it strangler-style.
  Gmail eval gate stays green throughout.
  **Shipped in `src/spine/item.ts`:** `Item<TPayload>` + `itemSchema`/`Party`;
  `EmailMeta extends Item<GmailPayload>` keeping flat email fields as views onto
  neutral slots; slot names match manifest `NeutralSlot`/`NEUTRAL_QUERY_AXES`.
  `makeEmailMeta()` is the single flat→Item mapping point.
- [x] **E3 (P1, done 2026-07-04)** — enrich — Taxonomy-as-config: labels + prompt template move
  into the vendor manifest; Gmail taxonomy becomes config #1, HubSpot config #2.
  Include-only prefilter and degraded mode stay engine-level (vendor-agnostic).
  **Shipped in `src/classify/`:** `taxonomy.ts` (`resolveTaxonomy` +
  `renderSystemPrompt` + `applyRules` rules-before-LLM evaluator),
  `default-taxonomy.ts` (Gmail taxonomy from manifest + `assertLabelsMatchEnum`
  drift guard). Split (eng review): engine owns the policy scaffold (recall-bias,
  thread-level, evidence, output contract); manifest owns labels + domain framing
  (`promptTemplate` trimmed to framing) + `rules`. Classifier flow is
  prefilter → rules → LLM; `ClaudeClassifier` defaults to Gmail so call sites are
  unchanged. `Classification.actionClass` initially stayed the 4-value enum
  (widened to manifest-defined labels in E6 for HubSpot taxonomy); precision tripwire added to
  `eval/run.ts` (`--min-precision`). Plan: `e3-taxonomy-config.md`. 42 classify
  tests; full suite 241 green.
- [x] **E4 (P2, done 2026-07-05)** — actions — Declarative action registry with safety tiers;
  re-register Gmail done/archive/snooze; add HubSpot create-task / add-note /
  update-deal-stage.
  **Current status:** the generic `ActionRegistry` remains as an offline safety
  and regression layer. The former direct Gmail and HubSpot write clients were
  removed on 2026-07-16. The current MVP exposes fixture actions only; any future
  live action must use a Composio-managed session and pass the preview, confirm,
  allowlist, and audit gates.
- [x] **E5 (P2, done 2026-07-04)** — planner — View-spec field catalog resolved from the
  manifest instead of the hardcoded enums in `src/viewspec/types.ts`; invalid
  spec still falls back to the vendor's default view.
  **Shipped in `src/viewspec/`:** `catalog.ts` (`fieldCatalogFromManifest`),
  `default-catalog.ts` (Gmail catalog + `assertCatalogsMatch` drift guard),
  `viewSpecSchemaFor(catalog)` builds the ViewSpec zod schema per manifest.
  Tier<2 manifest → group-only catalog → any real spec falls back to default.
- [x] **E5.5 (P1, done 2026-07-08)** — hubspot-tier-up — HubSpot manifest
  gained a business-object taxonomy and planner field catalog. These are now
  offline regression assets; real HubSpot access is Composio-managed and the
  former direct write clients are removed.
- [x] **E6 (P2, done 2026-07-08)** — eval — Frozen HubSpot corpus + CI gate mirroring the Gmail
  eval harness; measure classification quality per vendor, not globally.
  **Shipped:** `Classification.actionClass` now accepts manifest-defined labels
  while Gmail keeps the `ActionClass` helper/positive-class defaults;
  `applyRules` supports `{{now}}` for date-relative HubSpot rules; HubSpot
  manifest bumped to Tier 1 with `stalled_deal`, `overdue_task`,
  `unanswered_ticket`, and `fyi`; `eval/hubspot.seed.jsonl` freezes six CRM
  records; `npm run eval:hubspot:mock` runs the keyless manifest-rule gate and
  `.github/workflows/ci.yml` runs it beside Gmail's `eval:mock`.
- [x] **E7 (P3, done 2026-07-08)** — retro + connector #3 go/no-go — Measure time-to-connector
  for HubSpot; decide Zendesk vs Shopify (or stop and deepen) with that number.
  **Exit criteria (DX review, F8/F11):** (a) "connector authoring guide v1"
  written while the HubSpot pain is fresh + schema reference generated from the
  E-M zod schema (not hand-written); (b) split the measured number into
  "engine work forced by vendor #2" vs "connector work a third party repeats"
  — connector #3 is the real ≤2-week test, clean-room from docs + scaffold;
  (c) CI check enforcing the proof bar: PRs labeled `connector:*` touch only
  `src/connectors/<vendor>/` + manifest files (turns locked-decision-4 into a
  guardrail).
  **Progress 2026-07-08:** [connector-authoring-guide.md](connector-authoring-guide.md)
  is v1, [manifest-schema-reference.md](manifest-schema-reference.md) is
  generated from `src/manifest/schema.ts`, and CI checks both the generated doc
  and `npm run manifest:check`. `npm run connector:guard` enforces the
  `connector:<vendor>` PR boundary. [e7-hubspot-retro.md](e7-hubspot-retro.md)
  records the measured split and chooses Zendesk as connector #3, but not before
  E8 proves the interview/app loop.
- [x] **E-M (P1, done 2026-07-04)** — manifest — Single owned artifact: one
  zod schema for the whole vendor manifest + annotated `manifest.example.json`
  (Gmail as config #1) + loader + validation entry (`npm run manifest:check`,
  M###-coded teaching errors, referential integrity incl. JSON↔code seam).
  Manifest tiers 0-3 (read-only = Tier 0 only). E2-E5 fill this contract
  rather than defining slices. (DX review 2026-07-02, both voices.)
  **Shipped in `src/manifest/`:** `schema.ts` (full tier-0–3 contract),
  `errors.ts` (M0xx structural / M1xx internal / M2xx taxonomy / M3xx code-seam
  / M4xx tier-gating), `integrity.ts` (`checkIntegrity` + `checkTiers` +
  `checkCodeSeam`), `load.ts` (`loadManifest`, `$comment` doc-key stripping),
  `check-cli.ts`. The annotated Gmail- and HubSpot-shaped examples now declare
  Composio-managed auth. Their taxonomy, field, and JSON↔mapping drift checks
  remain offline regression coverage; neither manifest provides a direct vendor
  authentication or API path.
- [ ] **A0 (P1, POST-MVP VALIDATION, NEW id 2026-07-06 — content unchanged from
  product.md's Assignment)** — five manual FDE interview sessions: write the 10
  questions, run them on yourself using fixtures or Composio-managed sources and on ONE other
  tool-user, sketch the implied apps, record reactions verbatim. Output =
  question-tree v1 + first demand datapoint. No code; an afternoon. **Founder
  scope cut (2026-07-08):** A0 no longer gates the MVP; v0.2 ships with a seeded
  question tree and A0 validates/refines demand after the loop exists.
  Operating doc: [a0-fde-sessions.md](a0-fde-sessions.md).
- [x] **T-S (P1, done 2026-07-08)** — background sync worker — sync is now a
  real component before E8 choreography needs it. **Shipped:** sync-at-connect,
  `/api/sync/status` progress, single-flight guard, restart-aware status,
  periodic full-pull reconcile hook, and paginated reads. It is transport-neutral;
  real app sync must enter through Composio.
- [x] **E8-pre (P1, done 2026-07-08)** — A2UI evaluation spike recorded in
  [e8-pre-a2ui-verdict.md](e8-pre-a2ui-verdict.md): use the local AppSpec shell
  now while keeping an A2UI/AG-UI-shaped adapter boundary for later.
- [x] **E8 (P1, scaffold done 2026-07-05)** — elicit-skeleton — seeded
  question-tree content can now drive the MVP without waiting on A0; A0 later
  validates and revises the tree with real sessions. The compile/persist/renderer
  plumbing exists against a stub tree.
  **Shipped:** `src/elicit/` question tree + sessions + local persistence,
  `src/appspec/` versioned AppSpec + per-view validation, deterministic
  answer→app compile, and the generated-app shell in `src/ui/`.
- [x] **E9 (P2, scaffold done 2026-07-05)** — elicit-agent — mock agent
  follow-ups inside skeleton steps plus post-render refinement replay through a
  zod-validated overlay. Cost/budget failures degrade to pure skeleton mode.
- [x] **E10 (P2, scaffold done 2026-07-05)** — elicit-eval — Golden
  transcripts → expected app-specs. **Shipped:** `eval/elicit.goldens.jsonl`,
  `npm run eval:elicit`, and CI gate requiring schema-valid, no-fallback key
  field matches on ≥90% (currently 100% on the stub tree).

The historical 2026-07-08 sequence was **E5.5 ∥ T-S → E6 → E8-pre → seeded
E8 → E9 → E10 → A0 validation**. The scaffolded elicitation and sync work is
preserved. The 2026-07-16 architecture override removes the parallel direct
Gmail/HubSpot launch tracks: fixture workflows prove the core, optional real
apps enter only through Composio, and A0 remains post-MVP validation.

## v0.2 status (updated 2026-07-16)

v0.1.x was the engine refactor; it is complete. v0.2 closes the intent/interview
to AppSpec loop on user #0 using credential-free fixtures, while retaining the
E6/E8/E9/E10 and T-S work. Composio is the sole real-app boundary.

| Status | Task | Notes |
|---|---|---|
| Done | **E5.5** — HubSpot-shaped field catalog + taxonomy | Offline rules-first regression evidence; no direct connection path. |
| Done | **T-S** — background sync worker + reconcile + pagination | Transport-neutral sync infrastructure; real sources use Composio. |
| Done | **E6** — HubSpot eval corpus + CI gate | Per-vendor eval path and HubSpot CI gate are in main. Real-model prompt-contract coverage remains an E6 follow-up. |
| Done | **E8-pre** — A2UI verdict | Local AppSpec shell now; adapter-shaped boundary later. |
| Scaffold done | **E8** — interview skeleton + appspec compile + multi-view shell + spec sheet | Starts from seeded HubSpot/Gmail question trees; A0 validates later. |
| Scaffold done | **E9** — agent follow-ups + NL refinement overlay | Cost ceiling + degraded mode per product.md. |
| Scaffold done | **E10** — golden-transcript eval suite | ≥90% no-fallback gate; dual-generator rule. |
| Post-MVP | **A0** — 5 manual FDE sessions | Demand validation and question-tree tuning, not an MVP blocker. |

**Current v0.2 exit:** two materially different credential-free fixtures run
through the same compiler, renderer, and preview/confirm mock-action runtime;
one structured request or bounded interview deterministically recompiles a
persistent AppSpec. Optional live-app proof uses a Composio-managed connection
without adding vendor-specific auth or transport code.

Deliberately NOT in v0.2: direct vendor authentication/API clients, cross-vendor
joins, embedded vendor surfaces, production writes, and multi-user token
storage. New real-app coverage expands as tested Composio recipes.

Watch items carried into v0.2: post-generation edit rate (instrument in E9's
NL bar from day one); the flip trigger on the agent-surface decision; the
Gmail question tree is a real second authoring task inside E8, not free.

## Success criteria

- End-to-end demo runs with no live-vendor credentials.
- Two materially different fixture manifests use the same spine, compiler,
  renderer, and action runtime without core changes.
- One structured request or bounded interview compiles into a valid, persistent
  `AppSpec`, and revising the intent recompiles it deterministically.
- Registered mock actions support preview, validation, and an auditable result.
- Existing vendor-domain fixtures may remain regression signals, but are not
  connection implementations or connector-neutral MVP readiness gates.

## Risks

- **Platform abstraction without a clear user case.** Mitigation: keep the MVP
  to one complete workflow and require two contract fixtures only as a portability
  test, not as two separate products.
- **Connector-agnostic in name only.** Mitigation: automated conformance tests
  must prove the second fixture needs no spine, compiler, renderer, or action
  runtime changes.
- **Vendor coupling leaks into the core.** Mitigation: treat every direct vendor
  client or authentication import from a neutral module as a boundary failure.
- **Mock integration hides production complexity.** Accepted for this MVP;
  Composio handles managed authorization, while tested normalization, rate
  limits, production writes, and reconciliation remain explicit product work.

## NOT in scope (engine v1)

- Selling the engine as an SDK to SaaS vendors — still the deferred pivot
  recorded in design.md, unchanged.
- Free-form code-gen views (design.md Approach B).
- Cross-connector joins — later.
- Embedded vendor surfaces (app cards / ZAF / Shopify app extensions).
- Choosing or launching a primary production connector.
