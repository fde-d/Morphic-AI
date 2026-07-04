# Changelog

All notable changes to gmail-triage are documented here.
Format: [X.Y.Z.W] - YYYY-MM-DD with Added / Changed / Fixed / Removed sections.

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

- Test runner no longer crashes when the tool-owned `.gstack/` state directory
  is permission-locked (vitest crawl exclusion).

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
