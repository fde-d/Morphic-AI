# FDE Engine (v1 plan)

Created 2026-07-02. Status: ACTIVE.
**Update (2026-07-06, founder):** engine refactor is DONE — E1, E-M, E2, E3,
E4, E5 all shipped (v0.1.2.0–v0.1.6.0), Gmail recall gate green throughout.
The next-version plan (v0.2 arc, below under "Next version — v0.2") was
written directly by the founder + agent without a gstack review cycle; the
2026-07-02 gstack review reports and decision audit in product.md remain the
record for everything locked before this date.
Decision (founder, 2026-07-02 morning): the FDE engine is the most critical
piece of the application. **Gmail stays connector #1** (no pivot, nothing built
is thrown away); the [vendor API list](fde-vendor-api-list.md) becomes the
connector roadmap, with **HubSpot as connector #2** — the proof that the
engine is real.

**Update (2026-07-02 afternoon, founder — see [product.md](product.md)):** the
engine is now THE PRODUCT — Morphic, the AI Forward-Deployed Engineer. A new
core layer joins the stack: **elicitation** (FDE interview → app-spec), chosen
approach "Hybrid" (interview skeleton + agent follow-ups). Tasks E8-E10 below.
Everything previously locked here stands.

## What the FDE engine is

A system that connects to a vendor app, pulls its data and actions as
primitives, and renders a custom user interface on top (see
[fde-vendor-api-list.md](fde-vendor-api-list.md)). The malleable Gmail inbox in
[design.md](design.md) is instance #1 of this engine, not the whole product.
The engine is the generalization of what already exists in `src/`.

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

1. **Gmail stays connector #1.** The T1–T10 build (design.md) continues; the
   engine work must never break the Gmail launch path. The CI recall gate is
   the regression tripwire for every engine refactor.
2. **Connector roadmap comes from the vendor list.** HubSpot is connector #2
   (cleanest APIs, free test accounts, real CRM primitives, app-card surface,
   no CASA wall). Zendesk or Shopify is the #3 candidate. The list's
   "start with HubSpot" build order applies to *connector #2 onward*; Gmail
   already exists and keeps its slot.
3. **Rule of two.** No speculative abstraction before the HubSpot spike forces
   it. Spike first, extract second. An engine designed against one vendor is a
   guess; against two it is a contract.
4. **Proof bar:** the HubSpot read-only dashboard ships by adding a vendor
   manifest + connector code only — zero changes to spine core, planner, or
   renderer. If that holds, the engine is real. If it doesn't, the retro says
   exactly which layer leaked.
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
- **Auth + limits** — OAuth config, scopes, rate-limit/backoff policy.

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
  unchanged. `Classification.actionClass` stays the 4-value enum (widening
  deferred to the HubSpot-taxonomy epic); precision tripwire added to
  `eval/run.ts` (`--min-precision`). Plan: `e3-taxonomy-config.md`. 42 classify
  tests; full suite 241 green.
- [x] **E4 (P2, done 2026-07-05)** — actions — Declarative action registry with safety tiers;
  re-register Gmail done/archive/snooze; add HubSpot create-task / add-note /
  update-deal-stage.
  **Shipped in `src/actions/`:** `registry.ts` (`ActionRegistry` — the engine
  choke point: resolve action by name → enforce `safety === "safe-write"` →
  resolve executor by `executorRef` → validate params against `ActionDef.params`
  → run; `ActionError` codes `unknown_action`/`unsafe`/`no_executor`/`bad_params`/
  `not_found`). The registry owns policy; executors own the vendor write + spine
  effect. `gmail-executors.ts` re-registers done/archive/snooze as executors
  (`gmail.done`/`gmail.archive`/`gmail.snooze`) preserving the reconcile order
  (Gmail write first, spine drop second). `apply.ts` is now a thin Gmail adapter
  over the registry — public contract (`ActionRequest`/`ActionResult`/
  `ActionError`) unchanged, so `server.ts` and the client are untouched; the
  shipping Gmail path runs the same manifest-driven registry a second connector
  would. `src/manifest/gmail.ts` is the canonical validated `GMAIL_MANIFEST`.
  **HubSpot (real client, fake-tested):** `connectors/hubspot/write-port.ts`
  (`HubSpotWriter` + `MockHubSpotWriter`), `write-client.ts` (`HubSpotWriteClient`
  — POST tasks/notes, PATCH deal stage; auth/rate error mapping mirrors the read
  client), `executors.ts` (`registerHubSpotActions` + `HUBSPOT_WRITE_ACTIONS`
  action defs). The bundled hubspot manifest stays Tier 0 (bumping to Tier 3 is
  gated on HubSpot taxonomy + fieldCatalog, E3/E5 — M400/M401), but the executors
  exist in code and `hubspotCodeBinding` now lists their `executorRef`s so the
  JSON↔code seam (M300) resolves the moment the manifest bumps. 21 new tests
  (registry 9, HubSpot executors 6, write-client 6); full suite 262 green;
  `npm run manifest:check` green.
- [x] **E5 (P2, done 2026-07-04)** — planner — View-spec field catalog resolved from the
  manifest instead of the hardcoded enums in `src/viewspec/types.ts`; invalid
  spec still falls back to the vendor's default view.
  **Shipped in `src/viewspec/`:** `catalog.ts` (`fieldCatalogFromManifest`),
  `default-catalog.ts` (Gmail catalog + `assertCatalogsMatch` drift guard),
  `viewSpecSchemaFor(catalog)` builds the ViewSpec zod schema per manifest.
  Tier<2 manifest → group-only catalog → any real spec falls back to default.
- [ ] **E5.5 (P1, NEW 2026-07-06)** — hubspot-tier-up — HubSpot manifest
  Tier 0 → Tier 2. (a) HubSpot `fieldCatalog` (deal/task/ticket/contact/company
  fields from the spike's `PROPERTIES`, through E5's
  `fieldCatalogFromManifest`); (b) HubSpot taxonomy as manifest config:
  stalled_deal / overdue_task / unanswered_ticket / fyi — per spike finding 3
  these are largely computable from vendor status + dates, so lead with E3's
  rules-before-LLM slot and keep the LLM for the ambiguous remainder;
  (c) manifest bump activates the E4 write executors already in code
  (`hubspotCodeBinding` resolves M300; clears the M400/M401 tier gates).
  Tier 3 waits on the seeded E8 question tree; A0 validates and tunes it after
  the MVP loop exists. This is the v0-bar demo hero — the
  sharpened bar requires the judgment taxonomy running on HubSpot objects,
  not a plain dashboard.
- [ ] **E6 (P1, expanded 2026-07-06)** — eval — Frozen HubSpot corpus + CI gate
  mirroring the Gmail eval harness; measure classification quality per vendor,
  not globally. Measure real-portal volume/rate-limit behavior here (spike
  finding 9 budgeted it, never measured). **Folds in the overdue eng-review
  CRITICAL:** CI is still mock-only (`eval:mock`); add the budgeted real-model
  eval job (nightly or label-gated on PRs touching `classify/` or manifests)
  + prompt-contract snapshot tests (rendered prompt + tool schema per
  manifest). E3 shipped without this gate; it does not slip past E6.
- [ ] **E7 (P3)** — retro + connector #3 go/no-go — Measure time-to-connector
  for HubSpot; decide Zendesk vs Shopify (or stop and deepen) with that number.
  **Exit criteria (DX review, F8/F11):** (a) "connector authoring guide v1"
  written while the HubSpot pain is fresh + schema reference generated from the
  E-M zod schema (not hand-written); (b) split the measured number into
  "engine work forced by vendor #2" vs "connector work a third party repeats"
  — connector #3 is the real ≤2-week test, clean-room from docs + scaffold;
  (c) CI check enforcing the proof bar: PRs labeled `connector:*` touch only
  `src/connectors/<vendor>/` + manifest files (turns locked-decision-4 into a
  guardrail).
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
  `check-cli.ts`. Two annotated example manifests: `examples/gmail.manifest.json`
  (Tier 3, all sections) and `examples/hubspot.manifest.json` (Tier 0, matches
  the spike). The JSON↔code seam binds the HubSpot manifest to the connector's
  `PROPERTIES`/`LAST_MODIFIED_PROP` via `connectors/hubspot/manifest-binding.ts`
  (`hubspotCodeBinding`) — drift between `types.ts` and the manifest now fails
  M310/M311/M312. 23 tests; `npm run manifest:check` green.
- [ ] **A0 (P1, POST-MVP VALIDATION, NEW id 2026-07-06 — content unchanged from
  product.md's Assignment)** — five manual FDE interview sessions: write the 10
  questions, run them on yourself (HubSpot sandbox + Gmail) and on ONE other
  tool-user, sketch the implied apps, record reactions verbatim. Output =
  question-tree v1 + first demand datapoint. No code; an afternoon. **Founder
  scope cut (2026-07-08):** A0 no longer gates the MVP; v0.2 ships with a seeded
  question tree and A0 validates/refines demand after the loop exists.
  Operating doc: [a0-fde-sessions.md](a0-fde-sessions.md).
- [ ] **T-S (P1, NEW 2026-07-06)** — background sync worker — sync becomes a
  real component before E8 choreography needs it (eng review flagged; still
  synchronous inside `POST /api/sync` today). Sync-at-connect, `/api/sync/
  status` progress, single-flight guard, restart behavior; periodic full-pull
  reconcile hook (HubSpot deletes are invisible to incremental pulls — spike
  finding 4); paginate the app's own `GET /api/emails` read path alongside.
- [ ] **E8-pre (P1)** — A2UI evaluation spike before building the multi-view
  app shell: adopt/wrap/reject with reasons, recorded here; record the
  agent-facing-surface decision (product.md) alongside. Timeboxed <1 day.
- [ ] **E8 (P1)** — elicit-skeleton — MVP starts from a seeded per-vendor
  question tree instead of waiting on A0's five manual sessions. Interview
  skeleton: per-vendor question tree config + deterministic compile of stored
  answers → app-spec (multi-view extension of `src/viewspec/types.ts`, shape
  pinned in product.md). Per-step persisted state; resumable; answer revision
  recompiles. Renderer/app-shell: multi-view tab container + vendor-neutral
  action card. A0 later validates and revises the seed tree with real sessions.
- [ ] **E9 (P2)** — elicit-agent — Agent follow-ups inside skeleton steps +
  post-render refinement via generalized NL bar. Cost ceiling: 15 turns /
  ~$1 per interview → drop to skeleton-only. Degraded mode = pure E8.
- [ ] **E10 (P2)** — elicit-eval — Golden transcripts → expected app-specs.
  Gate: schema-valid WITHOUT fallback on ≥90% + key-field match (views,
  filters, actions). Degraded path always emits a valid spec. Mind the
  dual-generator pitfall: mock AND Claude paths both updated.

Sequencing against the Gmail plan: T9 (trust UI) and T10 (CASA/OAuth
verification) continue in parallel and are unaffected. ~~E1 can start now;
E2–E5 land only with the Gmail CI gate green~~ (done — gate stayed green).
E8 depends on E2+E5 (both done), E5.5, and the sync worker; A0 is now
post-MVP validation, not a gate. E9/E10 follow E8. The product.md **v0 bar**
(read-only HubSpot app from the interview; writes demoed on Gmail via T7) —
updated founder sequence as of 2026-07-08: **E5.5 ∥ T-S → E6 → E8-pre → seeded
E8 → E9 → E10 → A0 validation**. E5.5 carries the "E3 taxonomy config on
HubSpot objects" clause — the enrichment IS the demo hero.

## Next version — v0.2 (planned 2026-07-06)

v0.1.x was the engine refactor; it is complete. **v0.2 has one job: close the
interview→app loop on user #0** — the product.md v0 bar. Everything below is
ordered by dependency; nothing new enters scope until the loop closes.

| Order | Task | Ships as | Notes |
|---|---|---|---|
| 1 (now, ∥) | **E5.5** — HubSpot fieldCatalog + taxonomy, manifest → Tier 2 | v0.1.7.0 | Demo hero. Rules-first classification; activates the E4 executors already in code. |
| 1 (now, ∥) | **T-S** — background sync worker + reconcile + pagination | v0.1.9.0 | Pre-req for E8's sync-at-connect / reveal gating. Independent of E5.5; parallelize. |
| 2 | **E6** — HubSpot eval corpus + CI gate + real-model eval job | v0.1.8.0 | Closes the mock-only-CI CRITICAL before elicitation multiplies LLM surface area. |
| 3 | **E8-pre** — A2UI verdict | recorded here | <1 day; shell design finalizes only after this. |
| 4 | **E8** — interview skeleton + appspec compile + multi-view shell + spec sheet | v0.2.0.0 | Feature-flagged `/interview` until the bar. Starts from seeded HubSpot/Gmail question trees; A0 validates later. |
| 5 | **E9** — agent follow-ups + NL refinement overlay | v0.2.1.0 | Cost ceiling + degraded mode per product.md. |
| 6 | **E10** — golden-transcript eval suite | v0.2.2.0 | ≥90% no-fallback gate; dual-generator rule. |
| 7 | **A0** — 5 manual FDE sessions | no code | Post-MVP demand validation and question-tree tuning, not an MVP blocker. |

**v0.2 exit = the v0 bar, verbatim from product.md:** connect HubSpot sandbox
→ interview ≤10 min → working custom app with the judgment taxonomy running
(≥1 view + ≥1 safe action; writes demoed on Gmail), zero code edits; same loop
repeats on Gmail without engine-core changes. Due the same day the bar is hit:
target-user #1 named + a pricing hypothesis (CEO-review deadline — undated
"revisit later" is not allowed to survive into v0.3).

Deliberately NOT in v0.2 (unchanged from the locked scope): E7 retro +
connector-#3 go/no-go (runs after the bar, when the HubSpot number is real);
connectors #3+; cross-vendor joins; embedded surfaces; multi-user token
encryption. Standing queue item kept: /design-consultation (brand + DESIGN.md,
open since 06-30) should land before E8's UI work starts — it is the only
gstack-flagged item that blocks v0.2 quality rather than polish.

Watch items carried into v0.2: post-generation edit rate (instrument in E9's
NL bar from day one); the flip trigger on the agent-surface decision; the
Gmail question tree is a real second authoring task inside E8, not free.

## Success criteria

- HubSpot read-only dashboard live with spine core / planner / renderer
  untouched (decision 4's proof bar).
- Gmail recall gate green through every engine commit — the shipping product
  never regresses for the sake of the abstraction.
- Time-to-connector measured; target for a read-only connector: ≤ 2 weeks solo.
- One NL instruction ("show my deals as a board by stage") renders a custom
  HubSpot view through the same planner path Gmail uses.

## Risks

- **Refactor churn on a shipping product.** Mitigation: strangler migration,
  CI recall gate as tripwire, E2–E5 gated on green.
- **Over-abstraction from N=1.** Mitigation: E1 spike before any extraction
  (decision 3).
- **Two half-products.** The Gmail app remains the user-facing product and
  revenue story; engine milestones are internal until connector #2 proves.
  Do not market "the engine" before it has two working connectors.
- **HubSpot API depth** (associations, custom objects, property metadata).
  Mitigation: v1 sticks to core objects only — contacts, companies, deals,
  tasks, tickets.

## NOT in scope (engine v1)

- Selling the engine as an SDK to SaaS vendors — still the deferred pivot
  recorded in design.md, unchanged.
- Free-form code-gen views (design.md Approach B).
- Cross-vendor joins (one view over Gmail + HubSpot data) — later.
- Embedded vendor surfaces (app cards / ZAF / Shopify app extensions).
- Connectors #3+ before #2 meets the proof bar.
