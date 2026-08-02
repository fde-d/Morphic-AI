# Changelog

All notable changes to Morphic are documented here.
Format: [X.Y.Z.W] - YYYY-MM-DD with Added / Changed / Fixed / Removed sections.

## [0.2.0.0] - 2026-07-16

### Added

- Connector-neutral MVP runtime with two credential-free fixture adapters,
  materially different object contracts, and a shared conformance boundary.
- Deterministic structured-intent to AppSpec v1 compiler with persistent views.
- Preview-before-confirm safe mock actions and visible audit history.
- Authenticated `/api/mvp/*` routes for bootstrap, generation, preview,
  execution, and reset.
- Independent connector catalog and lifecycle routes for adding, syncing,
  selecting, and disconnecting optional read-only apps through Composio.
- Composio Session integration for independently managed Notion, Linear,
  Gmail, and HubSpot sources, including hosted authorization start/complete/
  cancel lifecycle and private per-session MCP endpoints.
- Allowlisted Composio read recipes and bounded generic normalization into the
  existing neutral Item, judgment, manifest, and AppSpec contracts.
- Server-side-only Composio project credentials, private MCP session headers,
  opaque account references, and credential redaction from public payloads.
- Desktop-first responsive Morphic workspace UI built from shadcn/ui primitives
  and Lucide icons.
- Automated conformance, readiness, API, and UI interaction proof plus live
  desktop/mobile browser verification.
- Vendor-domain regression coverage for HubSpot taxonomy, rules, field catalog,
  and a separately gated frozen corpus without adding a live vendor client.
- Elicitation scaffolding with persisted sessions, deterministic AppSpec
  compilation, refinement overlays, and golden transcript evaluation in CI.
- Background-sync infrastructure with run status, connect/manual reasons,
  persisted last-sync status, queued reconcile, and status-aware server flows.
- An A0 operating kit that treats five manual FDE sessions as post-MVP demand
  validation and question-tree tuning rather than a demo launch dependency.

### Changed

- Composio is the sole authentication and transport provider for real app
  connections; direct Google OAuth and HubSpot token paths are removed.
- Deterministic sync stays server-controlled instead of executing unrestricted
  tools directly from the browser.
- `npm run demo` starts from credential-free fixtures and does not construct a
  live connector unless the user explicitly adds one through Composio.
- Product metadata, PWA identity, readiness checks, and planning now describe
  the connector-neutral Morphic MVP.
- HubSpot field-catalog grouping and sorting advertise only neutral axes the
  current ViewSpec engine can execute; vendor-specific fields remain filterable
  regression inputs.

### Fixed

- Gmail's auto-include prefilter no longer emits `needs_action` for non-Gmail
  taxonomies such as HubSpot.
- Scheduled reconcile requests made while another sync is in flight now queue a
  follow-up reconcile instead of joining and disappearing.
- `fieldCatalogFromManifest` rejects unsupported group/sort axes instead of
  silently dropping them.

### Removed

- Direct Google OAuth, Gmail API, HubSpot private-token, pull, dashboard, and
  write-client paths. Real Gmail and HubSpot access now follows the same
  Composio-managed boundary as every other live app.

## [0.1.6.0] - 2026-07-05

### Added

- E4 actions: a vendor-neutral action registry. `src/actions/registry.ts` —
  `ActionRegistry` is the single choke point that turns a requested action name
  + params into a vendor write: resolve the manifest `ActionDef` by name, enforce
  `safety === "safe-write"` (no destructive writes in v1), resolve the executor
  by `executorRef`, validate params against `ActionDef.params`, then run.
  `ActionError` codes: `unknown_action` / `unsafe` / `no_executor` / `bad_params`
  / `not_found`. The registry owns policy; executors own the vendor write and any
  spine effect.
- HubSpot write path (real client, fake-tested): `write-port.ts`
  (`HubSpotWriter` + `MockHubSpotWriter`), `write-client.ts` (`HubSpotWriteClient`
  — POST tasks/notes, PATCH deal stage; auth/rate error mapping mirrors the read
  client; the deal id is `encodeURIComponent`-guarded before it reaches the URL
  path), and `executors.ts` (`registerHubSpotActions` + `HUBSPOT_WRITE_ACTIONS`:
  create-task / add-note / update-deal-stage). `hubspotCodeBinding` now lists the
  write `executorRef`s so the JSON↔code seam (M300) resolves once the manifest
  bumps to Tier 3.
- `src/manifest/gmail.ts` — the canonical validated `GMAIL_MANIFEST`, run through
  the same trust boundary `npm run manifest:check` uses.
- README "How it works" section + a mermaid diagram of the shared engine pipeline
  and the FDE interview loop.

### Changed

- Gmail's write actions (done / archive / snooze) are re-registered through the
  new engine registry as executors keyed by the manifest `executorRef`s, keeping
  the reconcile order (Gmail write first, spine drop only on success). `apply.ts`
  is now a thin Gmail adapter over the registry — its public contract
  (`ActionRequest` / `ActionResult` / `ActionError`) is unchanged, so `server.ts`
  and the UI client are untouched.

## [0.1.5.0] - 2026-07-04

### Added

- E3 enrich: taxonomy-as-config. The classifier's labels + prompt are resolved
  from the vendor manifest's `TaxonomyDef` instead of hardcoded TypeScript.
  `src/classify/taxonomy.ts` — `resolveTaxonomy(manifest)`,
  `renderSystemPrompt(tax)` (the single canonical prompt builder), and
  `applyRules(rules, item)`, the rules-before-LLM evaluator (6 ops with pinned
  semantics: `equals`/`notEquals`/`before`/`after`/`isEmpty`/`isNotEmpty`,
  missing field → no-match). `src/classify/default-taxonomy.ts` resolves Gmail's
  taxonomy from the validated manifest with a startup drift guard
  (`assertLabelsMatchEnum`) that fails loudly if the manifest labels drift from
  the spine `ActionClass` enum.
- Eval precision tripwire: `src/eval/run.ts` gains `--min-precision` (and
  `--precision-hard`). Recall stays the sole default release blocker; a precision
  drop from new labels/descriptions or rule auto-includes now surfaces as a WARN.

### Changed

- E3 split (eng review): the engine owns the classification policy scaffold
  (recall-bias, thread-level judgment, evidence quoting, output contract) and
  injects the manifest's label descriptions as the Classes block; the manifest's
  `promptTemplate` is now the vendor domain-framing block only. `ClaudeClassifier`
  consumes the resolved taxonomy and runs `prefilter → rules → LLM`; it defaults
  to Gmail so `eval/run.ts` and `pipeline/deps.ts` call sites are unchanged.
  Gmail ships zero rules, so its classify path is behavior-preserving.
- The duplicated prefilter `auto_include` verdict is extracted to one shared
  `autoIncludeVerdict()` in `src/classify/prefilter.ts`, called by both the
  Claude and Mock classifiers (was copy-pasted in each).
- Gmail manifest `taxonomy`: `promptTemplate` trimmed to the framing sentence;
  label descriptions carry the class definitions the engine renders.

## [0.1.4.0] - 2026-07-04

### Added

- E2 spine: vendor-neutral `Item` (`src/spine/item.ts`) — the payload-free
  primitive every connector's objects become (`id`, `vendorId`, `objectType`,
  `title`, `parties[]`, `createdAt`/`updatedAt`, optional `dueDate`/`status`,
  `sourceRef`, typed `payload`). Slot names match the manifest's `NeutralSlot` /
  `NEUTRAL_QUERY_AXES`, so E2 and E-M agree on the field catalog by construction.
  `itemSchema(payloadSchema)` keeps zod the trust boundary for persisted Items.
- E5 planner: manifest-driven field catalog (`src/viewspec/catalog.ts`,
  `default-catalog.ts`). The filter/group/sort enums are resolved from the loaded
  vendor manifest via `fieldCatalogFromManifest` + `viewSpecSchemaFor(catalog)`
  instead of hardcoded in `viewspec/types.ts`, so a second connector's planner
  learns its axes from ITS manifest with no viewspec edit (proof-bar decision 4).
  A startup drift guard (`assertCatalogsMatch`) fails loudly if the bundled Gmail
  manifest and the literal default catalog disagree.

### Changed

- E2 strangler migration: `EmailMeta` now extends `Item<GmailPayload>` and keeps
  its flat email fields (`from`/`subject`/`receivedAt`/…) as backward-compatible
  views onto the neutral slots. `makeEmailMeta()` is the single flat→Item mapping
  point (Gmail mapper, mock/eval corpus, test helpers). Every existing Gmail
  consumer (spine, ui, notify, actions, viewspec) compiles unchanged.
- Gmail manifest `fieldCatalog` now declares the full axis set the planner uses
  (`actionType`/`importance`/`party` added); the derived catalog is byte-identical
  to the pre-E5 hardcoded enums (enforced by the drift guard + tests).
- `NEUTRAL_QUERY_AXES` gains `party`/`actionType`/`importance`.
- Gmail recall eval gate stays green (recall 100%) through the migration; 223
  tests pass, typecheck + build + `manifest:check` (2/2) green.

## [0.1.3.0] - 2026-07-04

### Added

- E1 spike: HubSpot read-only connector on a timeboxed spike branch
  (`src/connectors/hubspot/`). CRM v3 client with private-app Bearer auth,
  paged full pull + incremental search-by-last-modified across
  contacts/companies/deals/tasks/tickets, typed auth/rate-limit errors,
  jittered exponential backoff, and a `HubSpotIngest.pull(cursor?)` port
  that returns vendor-neutral `ConnectorItem`s (draft of the E2 spine
  `Item`). `npm run hubspot:pull` + `npm run hubspot:dashboard` CLIs;
  static HTML dashboard shows per-type counts, deals-by-stage, overdue
  tasks, open tickets. 26 tests.
- E1 findings doc (docs/planning/spike-e1-hubspot.md): 9 abstractions
  vendor #2 forces (parties-as-list, vendor-truth status vs model class,
  merging store contract, batch association hydration, per-vendor cursor
  semantics + delete-reconcile hook, etc.), build-vs-adopt verdict
  (build; Composio/Nango/Merge revisit at connector #4+/E7, MCP fits E4
  action layer not ingest), and reuse-vs-rebuild verdict on the
  email-shaped spine (strangler-rebuild per E2; architecture holds,
  email nouns don't). Verified live against portal 343416056 on
  2026-07-04 (full + incremental + field mapping).

### Changed

- E1 checked off in docs/planning/fde-engine.md with pointer to the
  findings doc.

## [0.1.2.0] - 2026-07-02

### Added

- Product direction: Morphic, the AI Forward-Deployed Engineer — connect a
  vendor account, answer an FDE-style interview, get a generated custom app
  over that vendor's data (docs/planning/product.md, reviewed end-to-end with
  a locked build order and a validation gate before elicitation code).
- FDE engine plan: elicitation layer, owned manifest contract with progressive
  tiers, tasks E-M and E8–E10 (docs/planning/fde-engine.md).
- Vendor/API research list covering 30+ candidate integrations
  (docs/planning/fde-vendor-api-list.md).
- Project backlog (TODOS.md) seeded from the review pipeline.

### Changed

- The Gmail inbox plan is now "instance #1" of the engine; its architecture
  and build tasks stand unchanged (docs/planning/design.md, planning README).

### Fixed

- Test runner no longer crashes when tool-owned local state is
  permission-locked (vitest crawl exclusion).

## [0.1.1.0] - 2026-07-01

### Fixed

- "Show as a deadline calendar" (and any "deadline"/"due" instruction) now shows
  every email that has a due date, instead of rendering an empty view. A form due
  Friday is a deadline to you, even when the classifier files it as a form — the
  view now filters on "has a due date" rather than the internal deadline
  category, in both the instant offline interpreter and the Claude-powered one.
- Deadline views sort soonest-first by default; an explicit ordering in your
  instruction ("deadlines, newest first") still wins.

### Added

- Regression tests for the Claude view-generator's failure modes: malformed
  model output, off-topic instructions, missing tool responses, and API errors
  all safely fall back instead of breaking the view.
