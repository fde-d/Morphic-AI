# Product: Morphic — the AI Forward-Deployed Engineer

Status: ACTIVE — this is the product definition. Approved by founder 2026-07-02
(adversarial-reviewed, 10 issues fixed).
**Progress note (2026-07-08):** engine tasks E1, E-M, E2–E5 shipped
(v0.1.2.0–v0.1.6.0); server hardening (P1) shipped; the real-model CI eval
gate moved into E6. The seeded E8–E10 elicitation/AppSpec scaffold and T-S
background-sync work remain shipped capabilities; manual FDE sessions (A0)
remain post-MVP validation.

**Current MVP architecture override (founder, updated 2026-07-16):** the MVP
core is connector-agnostic, and Composio is the sole supported authentication
and transport layer for real apps. Direct vendor auth/API adapters are removed.
[mvp-architecture.md](mvp-architecture.md) is the source of truth for current
scope, proof bars, and sequencing. Earlier vendor-specific sequencing is
retained only as implementation history and is superseded.

Supersedes the product framing in [design.md](design.md). That document and its
Gmail T-tasks remain historical reference material; this override governs live
connection architecture and current MVP sequencing.

## What Morphic is

Businesses and individuals live inside vendor SaaS (HubSpot, Zendesk, Shopify,
Gmail, Jira...) whose one-size-fits-all interfaces don't match how any specific
user works. The expensive fix exists only at the top of the market: a human
Forward-Deployed Engineer sits with the client, asks what they need, and builds
custom software over the vendor's data. That does not scale down.

**Morphic does the FDE's job with an agent:** connect a vendor account → the
engine interviews you the way a human FDE would (or takes a freeform request) →
it assembles your custom app over that vendor's data and actions, on the spot.
Per-user software, no engineer.

Existing Gmail and HubSpot domain work demonstrates reusable engine
capabilities, not a supported connection model. The engine is the product; all
live account access runs through Composio.

## Premises (agreed 2026-07-02)

1. **The FDE engine IS the product.** Gmail inbox demotes to instance #1/proof.
2. **Elicitation is the new core layer** — the interview→app flow, built on the
   existing spine/planner/renderer.
3. **Generated apps stay bounded.** Composed from schema-validated app-specs +
   registered safe actions per vendor manifest. No arbitrary code-gen in v1.
4. **Keep reusable evidence, not duplicate connection stacks.** Existing domain
   manifests and corpora may remain regression assets, while direct vendor
   authentication/API adapters are replaced by the Composio boundary.
5. **Demand + target user: deliberately unvalidated.** Founder conviction + YC
   RFS thesis; founder is user #0 (dogfood). Accepted risk, logged — not
   evidence. The Assignment below smuggles the cheapest validation into work
   the build needs anyway.

## The app-spec (minimum v1 shape)

The engine's output artifact — what the interview compiles into and the
renderer consumes. Extends `src/viewspec/types.ts`:

- `views: ViewSpec[]` (1+) — each an existing schema-validated ViewSpec
  (layout/filter/groupBy/sort), fields resolved from the vendor manifest (E5)
  instead of hardcoded email enums.
- `actions` — subset of the vendor manifest's registered safe actions (E4)
  surfaced in this app.
- `title` + `defaultView`; navigation = simple tab/switcher.
- NOT in v1: notification rules, cross-vendor views, custom components. zod
  stays the trust boundary — invalid spec falls back to the vendor's default
  app, never a blank screen.

## Chosen approach: "Hybrid" (interview spine + agent follow-ups)

Three approaches were weighed (full pros/cons in the design doc):
- **"Interview"** — fixed FDE question tree per vendor, deterministic
  compile to app-spec. Testable, cheap, capped magic.
- **"Agent"** — freeform agent decides what to ask, composes the spec live.
  Truest to vision, hardest to eval, cost spikes.
- **"Hybrid" (CHOSEN)** — structured interview skeleton guarantees coverage
  (evalable, never dead-ends); agent generates adaptive follow-ups inside each
  step; post-render refinement through the generalized NL bar. Ships as
  Interview first, layers Agent incrementally. Degraded mode = pure skeleton.

(Labels named, not lettered — design.md already uses "Approach A/B" for the
bounded-view-spec vs code-gen axis.)

**Effort honesty:** elicitation layer alone ≈ CC 1-2 wks. Full success
criteria transitively require E1-E5 (engine refactor, gated on Gmail CI
staying green) — combined critical path ≈ CC 3-5 wks solo. The v0 bar below is
NOT reachable on E1 alone: canonical sequence is E1 → E2+E5 → E8, plus E3
taxonomy on HubSpot objects (see Success criteria + Eng hardening).

**Interview session state (v1):** state persists per skeleton step — answered
steps survive agent failure/abandonment; sessions resumable; revising an
earlier answer recompiles the app-spec from stored answers. Per-step answers
are the source of truth, not the transcript.

**Cost ceiling:** max 15 agent turns / ~$1 per interview; on hit, session
drops to skeleton-only mode and still produces a valid app-spec.

## Competitive position (added by CEO review, 2026-07-02)

The question every milestone must answer: **"why doesn't Claude + a HubSpot
MCP connector already do this?"** Threats, in order:
1. **Chat agents + MCP connectors** (Anthropic, OpenAI) — make the connector
   layer a commodity and an ephemeral version of this product a prompt away.
   Morphic's answer: persistent, validated, trusted apps vs ephemeral chat —
   evals, taxonomy quality, and trust UX are the moat, not view generation.
2. **Vendor-native AI** (HubSpot Breeze, Zendesk AI) — eats per-vendor
   customization from inside. Answer: cross-role judgment layer (evidence +
   confidence + action taxonomy) that native dashboard editors don't ship.
3. **AI internal-tool builders** (Retool/Glide adding generate-from-
   description) — answer: zero-build interview UX for non-builders.
4. **Same YC RFS, many teams** — speed + the interview corpus (gated on the
   deferred privacy design) are the compounding assets.
5. **Sandbox-plugin hosts** (BYO-coding-agent runtimes) — see "YC RFS
   positioning" section below (added 2026-07-04).

Consequence for connectors: **E1's spike output must include a build-vs-adopt
verdict on MCP servers / unified-API vendors (Composio, Nango, Merge) for the
connector layer.** If adopt wins, Morphic is the interview + judgment + trust
layer over commodity connectors, and the vendor roadmap collapses to "whatever
has an MCP server." Hand-rolling a 2-week connector that a commodity layer
gives away is negative-value work.

## YC RFS positioning + agent-surface decision (added 2026-07-04)

Answers to the YC RFS "dynamic software interfaces" questions
(ycombinator.com/rfs#dynamic-software-interfaces), settled in founder
discussion 2026-07-04. These are positioning statements for the application
and standing constraints for the build.

### The three RFS questions

1. **How does a developer make software accessible to a user's agents?**
   The delivery unit shifts from "app" to "capability contract." Morphic's
   manifest + connector split is the answer: the manifest (declarative JSON,
   zod-validated, versioned) declares objects/fields, taxonomy, registered
   safe actions with safety tiers, auth, and the question tree; the connector
   (code module `{ ingest, executors, capabilityCheck }`) fulfills it. Agents
   consume the contract — never the UI, never a binary. UI stops being a
   shipped artifact and becomes a runtime compilation target.
2. **Source code or packaged binaries?** Neither — false dichotomy. Source is
   too much (agents need schemas + action semantics, not the vendor's stack;
   vendors will never ship source anyway); binaries are too opaque (no
   introspection, no safe composition). Versioned declarative contracts are
   the right altitude: the schema IS the interface, and schema validation
   (zod) replaces code audit as the trust boundary. Invalid spec → vendor
   default app, never a blank screen.
3. **Front-end only, or middleware on the fly?** Middleware is where the
   value is — but bounded and tiered, mirroring the manifest tiers: Tier 0
   visual (views/layout/filter — commodity, any generative-UI tool),
   Tier 1 judgment middleware (enrichment taxonomy with evidence +
   confidence — the moat; required by the v0 bar), Tier 2 action middleware
   (registered safe writes, preview + confirm, idempotency, audit log),
   Tier 3 elicitation (the interview compiles intent into all of the above).
   Position: arbitrary code-gen is the wrong mechanism for on-the-fly
   middleware — un-evalable, un-trustable. Bounded composition over declared
   capabilities covers most real use-cases with trust intact. Everyone else
   picks frontend-only (safe, shallow) or code-gen (deep, untrustworthy);
   Morphic's bet is that tiered capability contracts thread the needle.

### Decision: Morphic IS the agent (v1), not the surface FOR agents

Two shapes were weighed: (A) Morphic is the agent — it interviews, composes,
and renders; the user brings nothing. (B) Morphic is infrastructure a user's
OWN coding agent targets (manifest + runtime exposed, e.g. as an MCP surface).

**Decided: A for v1.** Target users (business tool users) have no coding
agent and won't in v1's lifetime; developers who have agents don't need
Morphic. A owns the trust moat (evidence, confidence, safe actions, interview
corpus) and is demoable and priceable. B has fatal v1 problems: chicken-egg
distribution and a standards war (MCP, A2UI) a solo founder loses by default.

Not actually a fork: Morphic-as-agent already consumes the same contract a
foreign agent would, so B is an exposure decision, not a different product
("headless Morphic").

**Standing architecture constraint (costs ~nothing now, refactor later):**
the app-spec + action layer stays PRODUCER-NEUTRAL — nothing may assume
Morphic's own interview is the only spec producer. A foreign agent producing
a valid app-spec through an exposed endpoint must remain structurally
possible. Already nearly true (compile is a pure function; zod validates any
producer) — keep it true. Record the agent-facing-surface decision at E8-pre
alongside the A2UI verdict.

**Flip trigger:** if the E1 spike or the five validation sessions surface
real users already driving coding agents against their SaaS and wanting
persistence/safety, B jumps the queue.

**One-line RFS narrative:** Morphic is the agent for users who don't have
one, and the trust runtime for agents when users do. One contract layer
serves both.

### Threat #5 detail: sandbox-plugin hosts (observed 2026-07-04)

Example: dynamic-software.rhys.dev — a running host app that a user's coding
agent extends at runtime. The agent writes a REAL plugin (own backend code,
private storage, iframe UI) and POSTs it to the live host; sandboxing
contains it; no redeploy. Opposite end of the same RFS:

- Their user: a developer who already has a coding agent. Morphic's user:
  has none.
- Their safety bet: let the agent write anything, wall it off (sandbox).
  Morphic's: never let anything unapproved in (schema + registered actions),
  so no wall needed.
- Their substrate: an empty host app. Morphic's: the user's real vendor data.

Watch item: if BYO-agent + sandbox becomes broadly trusted, the "arbitrary
code is unsafe" half of Morphic's pitch weakens. Counter (stable): a sandbox
protects the HOST app, not the user's HubSpot — writes to real business data
need the approved-parts model regardless. Application-ready contrast line:
"others answer this RFS by giving developer agents a sandbox; we answer it
for the person who has no agent, over data where sandboxing isn't enough."

## Success criteria

- **v0 bar (corrected by eng review — true chain: E1 → E2+E5 → E8, plus E3
  taxonomy config):** read-only HubSpot app generated from the FDE interview —
  views only; write actions demoed on Gmail where T7 already ships them.
  "Reachable on E1 alone" was wrong: the interview→app loop needs E8, which
  needs the neutral spine (E2) and field catalog (E5). The combined ~CC 3-5 wk
  estimate in Effort honesty is the real number. **Sharpened (CEO review):**
  the bar is an app a HubSpot power user could NOT click together in HubSpot's
  own view editor in 10 minutes — which REQUIRES the E3 enrichment taxonomy
  (stalled_deal / overdue_task with evidence + confidence) running on HubSpot
  objects in v0. A plain read-only dashboard proves nothing (Codex eng #2).
- **Loop closes on user #0** (gated on E1-E5; HubSpot write needs E4):
  connect HubSpot sandbox → complete interview ≤10 min → working custom app
  (≥1 view + ≥1 safe action: create task / add note / update deal stage), zero
  code edits.
- Same loop repeats on Gmail without engine-core changes (two-connector proof
  bar holds through the new layer).
- **Interview eval suite:** golden transcripts → expected app-specs. Generator
  emits a schema-valid spec WITHOUT fallback on ≥90% of golden transcripts AND
  matches expected specs on key fields (views, filters, actions). Degraded
  path always produces a valid spec.
- Gmail classifier recall gate stays green through every commit.
- One non-founder completes the interview and asks to keep the app (first
  demand datapoint — after user #0 works).
- **Post-generation edit rate** (CEO review): track how heavily generated apps
  get reworked through the NL bar. If every app needs heavy rework, the
  interview is theater and refinement is the product — that finding changes
  the roadmap.
- **Deadline (CEO review):** target-user #1 and a pricing hypothesis are due
  the day the v0 bar is hit — not "revisit later."

## Open questions

1. Target user #1 — deliberately open until the loop works on user #0.
2. Monetization — prosumer inbox subscription no longer fits engine-as-product
   (per-app? per-seat? usage?). Revisit after the HubSpot demo exists.
3. Interview content — the per-vendor FDE question tree (Assignment output).
4. App-spec range beyond v1 (notification rules, dashboards, richer nav).
5. How much of the T5 Gmail UI generalizes into the app renderer.

## Risks

- **Demand unvalidated by choice** — twice declined; mitigated only by the
  Assignment's smuggled validation. Watch that it happens.
- **Refactor churn on shipping product** — strangler migration; Gmail CI
  recall gate is the tripwire (fde-engine.md).
- **Two half-products** — engine milestones stay internal until connector #2
  proves; don't market "the engine" before two working connectors.
- **Agent-loop reliability** — bounded by the skeleton (never dead-ends) +
  cost ceiling + degraded mode.

## Dependencies

- Engine tasks E1-E7 + elicitation tasks E8-E10 ([fde-engine.md](fde-engine.md)).
- Renderer/app-shell extension: multi-view container + vendor-neutral action
  card (`ActionCard` assumes sender/subject today).
- T9 (trust UI) pattern carries into generated apps (evidence/confidence on
  every generated view); T9 itself stays on the Gmail track.
- Known pitfall: dual generators — interpretation changes must land in BOTH
  mock and Claude generators or the fix only exists offline.

## The Assignment — Post-MVP Validation (founder override, 2026-07-08)

Original 2026-07-02 gate: E8 would not start until FIVE manual FDE interview
sessions were done with real tool-users, sketches produced, and reactions
recorded verbatim. Founder override on 2026-07-08: this is no longer required
for the MVP. v0.2 starts from a seeded question tree, proves the interview→app
loop first, then uses A0 to validate demand and tune the tree after there is
something concrete to show.

Run the FDE interview manually, twice:
1. Write the 10 questions a real FDE would ask a new client (this IS the
   Hybrid skeleton content — the build needs it anyway).
2. Answer them yourself for your own HubSpot sandbox + Gmail; hand-sketch the
   app each answer-set implies.
3. Run the same 10 questions on ONE other person who lives in a business tool;
   sketch their app; record their reaction verbatim. "When can I have this" =
   first demand datapoint. A shrug = learned it before writing the agent.

Costs an afternoon, no code, produces the first real demand datapoint and the
post-MVP question-tree revision.

Runnable artifact: [fde-interview-kit.md](fde-interview-kit.md) contains the
10-question script, five-session evidence checklist, capture template, and
manual question-tree draft. Fill that before starting E8 code.

---

# CEO review additions (autoplan, 2026-07-02)

## Landscape (searched 2026-07-02)

- FDE is the fastest-growing AI job (42x 2023→25); Microsoft Frontier $2.5B,
  AWS $1B, Anthropic-Deloitte $1.5B, OpenAI-Bain $10B — ALL human staffing
  aimed at enterprises. Downmarket automation of the FDE function: unoccupied.
  EUREKA (logged): giants scale FDEs with bodies; Morphic bets the
  interview→compose loop is automatable below the enterprise line.
- Generative-UI rendering is commoditizing (Google A2UI standard, CopilotKit,
  Vercel AI SDK). Rendering is NOT the moat; the FDE interview + vendor
  primitive depth is. Consequence: E8-pre spike (below).

## Accepted scope (SELECTIVE EXPANSION cherry-picks, auto-decided P2/P4)

- **E8-pre (done 2026-07-08):** A2UI evaluation spike before building the
  multi-view app shell — [verdict](e8-pre-a2ui-verdict.md): wrap the idea, do
  not adopt the runtime for v0. Build local AppSpec/ViewSpec shell now, keep the
  boundary A2UI/AG-UI-shaped for a later adapter.
- **E8+:** interview "spec sheet" — render the stored per-step answers as the
  FDE's understanding of the user; shareable; powers the app-reveal moment.

## Architecture (Section 1)

```
                    ┌────────────── vendor manifest ──────────────┐
                    │ objects/fields · taxonomy · actions · auth   │
                    │ question tree (NEW)                          │
                    └──────┬──────────────┬──────────────┬─────────┘
                           ▼              ▼              ▼
  Connector ──▶ Ingest ──▶ Enrich ──▶ Spine ──▶ Planner ──▶ Renderer
  (gmail│hubspot)  port    classify    store    viewspec     ui/
                           │                        ▲        multi-view
                           │                        │        shell (NEW,
  User ──▶ src/elicit/ (NEW) ── compile ──▶ src/appspec/ ──▶ after E8-pre)
           interview engine   (pure fn)    AppSpec{views[],
           skeleton+agent                  actions,title,
           per-step state                  defaultView,specVersion}
```

Flow shadow paths (interview): nil answer on required step → step re-asked;
empty compile result (0 views) → invalid, vendor default app + banner; agent
failure/timeout → skeleton-only continue; extraction JSON invalid → zod
reject, one retry, then skeleton phrasing. Single point of failure = Claude
API → same degraded-mode posture as `resilient-classifier`.

## Error & Rescue Registry (Section 2)

| CODEPATH | FAILURE | EXCEPTION | RESCUED | ACTION | USER SEES |
|---|---|---|---|---|---|
| elicit/agent step | LLM timeout/5xx | AgentUnavailable | Y | 1 retry → skeleton mode | "continuing with standard questions" |
| elicit/agent step | budget hit (15 turns/$1) | AgentBudgetExceeded | Y | skeleton mode | subtle notice, interview continues |
| elicit/extract | malformed/refused JSON | ExtractionParseError | Y | 1 retry → skeleton phrasing | re-asked question |
| elicit/store | session file unreadable | SessionCorrupt | Y | restart interview, keep raw answers | apology + restart |
| appspec/compile | 0 views / schema fail | AppSpecValidationError | Y | vendor default app | default app + "couldn't build that yet" banner |
| hubspot/client | 401/403 | HubSpotAuthError | Y | re-auth prompt | "reconnect HubSpot" banner (mirrors Gmail T1) |
| hubspot/client | 429 | RateLimitError | Y | reuse `ingest/gmail/backoff.ts` (extract to lib) | sync status |
| hubspot/client | partial scope (some objects 403) | ScopeMissing | Y | surface which objects | "connect with more permissions" |
| manifest load | invalid manifest | ManifestValidationError | Y | fail loud at startup | dev-facing error, app refuses boot |

No silent rows. LLM refusal/empty/hallucinated-JSON each mapped (rows 3).

## Security (Section 3)

- HubSpot OAuth tokens: same local storage pattern as Gmail (`ingest/gmail/auth.ts`);
  fine single-user, **flagged for multi-user** (encrypt-at-rest) — TODOS.
- New env: `HUBSPOT_CLIENT_ID/SECRET` → `.env.example` update (task).
- Prompt injection via vendor data (CRM record names feeding prompts): same
  posture as classifier — bounded structured outputs, zod trust boundary,
  no tool-use from vendor-data-derived text.
- Action registry safety tiers already exclude destructive ops in v1.
- Prefer raw REST client (google-api.ts pattern) over HubSpot SDK dependency.

## Interaction edges (Section 4)

Double-submit answer → idempotent per step-id. Navigate away → resume (specced).
Revise answer → recompile (specced). Zero vendor objects → EmptyState reuse.
10k+ deals → initial sync cap (90 days / 1k objects) + pagination; raise later.

## Tests (Section 6 diagram — gaps become E-task test requirements)

```
NEW UX FLOWS: interview step-through / resume / revise / agent-degrade /
              app reveal / spec-sheet view          [→E2E + component]
NEW DATA FLOWS: answers→compile→AppSpec→store→render [unit: compile pure fn]
                hubspot pull→map→spine               [unit + recorded fixtures]
NEW CODEPATHS: budget ceiling; extraction retry; manifest validation;
               appspec zod (invalid/empty/1/n views) [unit each]
NEW INTEGRATIONS: HubSpot REST (429/401/pagination)  [fixture tests]
NEW ERROR PATHS: all Section-2 rows                  [each branch tested]
EVALS: E10 golden transcripts (mock AND Claude prompt-contract — dual-generator
       pitfall); existing classifier recall gate stays green in CI
```

2am-Friday test: CI eval gate on golden transcripts. Hostile QA: 10k-char
emoji answer → extraction schema max lengths. Chaos: kill agent mid-interview
→ resume from per-step state.

## Performance (Section 7)

Agent step p99 3-5s → typing/progress state (design phase). HubSpot rate
limits → shared backoff. Spine stays payload-free (sourceRef + fetch-on-demand
holds for CRM). App-spec cached (existing view-persistence pattern).

## Observability (Section 8)

Per-interview session log: step timings, agent turns used, budget hits,
extraction retries. Counters: interview completion rate, compile failure rate,
app-render success, per-connector sync health. Transcript + answers persisted
→ any bug reconstructable from disk. Runbook: degrade-rate spike → API status;
compile-failure spike → schema drift between generators.

## Deployment (Section 9)

No migrations (file store). `/interview` behind a feature flag until v0 bar.
`specVersion: 1` field in AppSpec — the schema is THE contract; version it
from day one. Rollback = git revert + flag off; stored app-specs re-render on
default path if schema regresses.

## Long-term (Section 10)

Reversibility 4/5 (additive modules; engine refactor gated by CI). Debt named:
question-tree content per vendor = ongoing editorial cost (owner: founder).
Platform potential: manifest = plugin architecture, deliberate. After v1:
connectors #3+, A2UI adoption decision recorded at E8-pre.

## Design intent (Section 11 — deepened in design phase)

Interview must not feel like a form: agent follow-ups + progress copy +
the app-reveal moment (spec sheet supports it). States: agent-thinking,
extraction-retry, resume, reveal. Reuses locked design system (shadcn/ui,
web-first). Full pass in autoplan Phase 2.

## What already exists (leverage map)

`Ingest` port + backoff + auth patterns (Gmail) → HubSpot connector template.
`resilient-classifier` → degraded-mode pattern for agent. `viewspec`
zod/apply/cache → AppSpec foundation. `ui/` components + Empty/Skeleton/Status
→ app shell parts. `eval/` corpus pattern → golden transcripts. Nothing new is
built where these apply.

## NOT in scope (v1, this review)

Multi-app per user; cross-vendor interview memory/profile; template gallery;
manifest validation CLI (taste — at gate); notification rules in app-spec;
cross-vendor joins; embedded vendor surfaces; connectors #3+; multi-user
token encryption (single-user v1).

## Dream state delta

CURRENT: Gmail triage app (T1-T8, T9 partial) + engine on paper →
THIS PLAN: vendor-neutral engine + interview→app loop closed on user #0,
two connectors → 12-MO IDEAL: 5-10 connectors, minutes-to-app, interview
corpus compounding, per-seat monetization. This plan is the required middle
step; nothing in it points away from the ideal.

# Eng review additions (autoplan Phase 3, 2026-07-02)

## Interview session state machine (Section 1)

```
IDLE ─connect vendor→ [SYNC starts in background]
FRAMING ("~8 questions, ~10 min") ─start→ STEP(n)
STEP(n) ─answer→ EXTRACT ─ok→ STEP(n+1)
  STEP(n) ─agent follow-up (≤ budget)→ STEP(n) [depth++, progress unchanged]
  EXTRACT ─invalid→ RETRY(1) ─fail→ SKELETON_PHRASING (re-ask plainly)
  any state ─abandon/close→ SUSPENDED ─resume→ STEP(n) [answers intact]
STEPS_DONE ─compile (pure fn)→ SPEC_REVIEW (editable) ─[Build]→
  AWAIT_FIRST_DATA (only if sync lagging; spec-sheet bridge) → REVEAL → APP_ACTIVE
APP_ACTIVE ─NL refine→ overlay ops++ (replayable)
APP_ACTIVE ─revise answer (via spec sheet)→ recompile + replay overlay
Invalid transitions prevented by: per-step persisted state is the only
source of truth; EXTRACT never advances without a stored answer.
```

## Eng contracts (Section 1-2 findings, auto-decided)

- **Overlay determinism (conf 8/10):** NL refinement overlay = ordered, typed,
  zod-validated ops; replay is a pure fold over the compiled spec. Same
  (answers, overlay) → same app-spec, or E10 evals can't assert anything.
- **Session storage:** same storage layer as the spine store, separate
  `elicit/` namespace. No new persistence tech (boring by default).
- **Manifest schema versioned:** `manifestVersion` field, zod-validated,
  loaded at boot, fail-loud (registry row stands).
- **Mock pair rule extends to elicitation:** `MockInterviewAgent` +
  `MockExtractor` (keyless dev/eval) alongside Claude implementations —
  same dual-generator discipline as viewspec (prior learning, conf 9/10).
  Any interpretation change lands in BOTH or it only exists offline.
- **Per-view zod contract:** appspec validation returns per-view results
  (valid[] + failed[] with reasons), not a single parse throw — required by
  the partial-compile design fold.

## Test coverage diagram (Section 3 — greenfield layer, every path a build-with-tests requirement)

```
CODE PATHS (planned)                          USER FLOWS
[+] elicit/session                            [+] Interview
  ├ [GAP] advance/back/skip                     ├ [GAP][→E2E] full interview → app
  ├ [GAP] resume after abandon                  ├ [GAP] resume mid-interview
  ├ [GAP] revise → recompile + replay           ├ [GAP] budget hit → skeleton continues
  └ [GAP] SessionCorrupt → answers kept         └ [GAP] skip → assumed + marked
[+] elicit/agent                              [+] Spec sheet
  ├ [GAP] budget ceiling 15 turns/$1            ├ [GAP] edit answer → recompile
  ├ [GAP] AgentUnavailable → skeleton           └ [GAP] export
  └ [GAP][→EVAL] follow-up quality (E10)      [+] Reveal
[+] elicit/extract                              ├ [GAP][→E2E] two-beat, data ready
  ├ [GAP] malformed JSON → retry → skeleton     └ [GAP] sync lag → spec-sheet bridge
  └ [GAP] refusal / empty                     [+] Generated app
[+] appspec/compile (pure)                      ├ [GAP] partial compile → placeholder tab
  ├ [GAP][→EVAL] golden ≥90% no-fallback        ├ [GAP] param-action popover → reconcile
  ├ [GAP] per-view partial results              └ [GAP] NL refine survives recompile
  ├ [GAP] 0 views → dignified rescue
  └ [GAP] title/label caps + dedupe
[+] appspec/overlay
  ├ [GAP] replay determinism
  └ [GAP] survives answer revision
[+] hubspot/client
  ├ [GAP] 401/403/429 + backoff (fixtures)
  ├ [GAP] pagination + initial cap
  └ [GAP] ScopeMissing partial pull
[+] manifest/loader
  └ [GAP] invalid manifest → fail loud at boot

REGRESSION (IRON RULE): the E2-E5 strangler refactor touches classify/spine/
viewspec — the existing Gmail eval corpus + CI recall gate IS the regression
suite and MUST stay green on every commit; existing unit tests are not
deleted during migration.
COVERAGE: 0/26 planned paths (greenfield) | eval suites: classifier (existing,
gate) + E10 interview goldens (new)
```

Framework: vitest (existing convention, `*.test.ts` + `src/ui/test-setup.ts`).

## Eng hardening (Codex eng voice folds, 2026-07-02)

1. **Answers persisted append-only, raw + extracted separately** — makes the
   SessionCorrupt "keep raw answers" rescue actually possible, and makes
   version-mismatch recovery tractable (regenerate anything from answers).
2. **Registry correction:** ManifestValidationError is RESCUED=N by intent —
   fail-fast at boot, dev-facing. Mislabeled before.
3. **Partial scope = spec pruning, not banner-only:** views referencing
   unavailable objects prune from compile into placeholder tabs (same per-view
   mechanism), with re-consent CTA.
4. **Item flatness is a named bet:** v1 models associations minimally
   (`parties` + `sourceRef` fetch-on-demand); association/stage-history
   reasoning is explicitly OUT of v1. **E1 spike must report whether flat Item
   suffices for the judgment taxonomy on real CRM data** — if not, that's an
   E2 redesign trigger, not a leak into planner/renderer.
5. **Manifest = static contract + runtime capability negotiation:** manifest
   declares base objects/fields; at connect, a capability check discovers
   scopes granted, objects available, dynamic properties (cached per account).
   Static JSON alone won't survive custom fields (Codex #4).
6. **Overlay semantics completed:** conflict rule = last-write-wins per
   view/field with provenance tag; a replay op that no longer applies surfaces
   in the spec sheet as "couldn't keep this refinement" — never silently
   dropped; ops list visible/editable in the spec sheet (undo = remove op).
7. **Lazy enrichment + budget:** enrich hero-view items first, queue the rest;
   per-account enrichment budget; stale-data indicator in generated views.
   Reveal gate = first page + hero view enriched, not full corpus.
8. **Write-action hardening (E4):** parameterized writes get preview +
   explicit confirm tier ("safe-write with confirm"), idempotency keys, and a
   local action audit log. Updating a CRM is not archiving an email.
9. **OAuth hardening:** PKCE + state on both vendors, refresh rotation,
   documented token file permissions. Transcripts/answers classified as
   business-sensitive: same care as email metadata; exports carry the same
   classification.
10. **Version/migration story:** sessions, overlays, app-specs all carry
    versions; on mismatch, regenerate from answers (possible because of fold
    #1). "No migrations" was false comfort.
11. **E1 build-vs-adopt criteria pinned BEFORE implementation:** OAuth depth,
    associations, action support, latency, pricing, data rights, scope
    handling, failure behavior. Raw-REST (audit row 13) demoted to
    spike-default only — the verdict decides production.
12. **Test contracts deepened:** prompt-injection fixtures (CRM record text →
    prompts), overlay replay property tests, action idempotency tests,
    confidence-calibration assertion added to E10 (bands must mean something).

## Eng deep findings (Claude eng voice, code-verified — folded)

**P1 / do before E1:**
- **Server hardening (CRITICAL, conf 10 — `src/server/server.ts:146`):** server
  binds all interfaces with CORS `*` and zero auth. Today: LAN-readable mailbox
  metadata + write actions. After this plan: CRM records, interview answers,
  LLM budget, deal mutations. Fix: bind `127.0.0.1`, CORS = Vite dev origin,
  local bearer token even single-user, unauthenticated-access tests.
- **Real-model eval gate (CRITICAL for plan logic, conf 10 — `.github/workflows/
  ci.yml`):** CI runs keyless Gmail/HubSpot gates (`eval:mock`,
  `eval:hubspot:mock`); the Claude classifier path (prompt, tool schema) is
  still not gated. E3 moves taxonomy prompts into manifests — exactly
  what the gate can't see. Fix: budgeted real-model eval (nightly or label-gated
  on PRs touching classify/ or manifests) + prompt-contract snapshot tests
  (rendered prompt + tool schema per manifest). E3 merge blocks on this. Same
  decision applies to E10's Claude-path goldens.

**Architecture (folded into E-task contracts):**
- **E5 is a runtime type-system redesign** (conf 9): ViewSpec enums are static
  zod threaded through apply.ts switches, label maps, view-persistence,
  BOTH generators, and the UI. E5 = `FieldCatalog` contract (field id, kind,
  label map, group order, missing-value rule) + per-manifest runtime zod +
  **conformance test: Gmail manifest reproduces today's ViewSpec behavior
  byte-for-byte.** Budgeted as its own multi-day task.
- **Spine store identity + versioning** (conf 9): composite key
  `${vendorId}:${id}` (bare ids collide across vendors); `snapshotVersion` in
  the snapshot; corrupt/mismatched file NEVER silently starts fresh (current
  behavior wipes spine/snoozes/cursor) — migrate or fail loud.
- **Background sync is a real component:** current sync is synchronous inside
  POST /api/sync. Sync-at-connect + reveal gating need a background worker,
  `/api/sync/status` progress, single-flight guard, restart behavior. Explicit
  task before E8 choreography.
- **Manifest referential integrity is correctness, not taste:** at load,
  cross-validate question tree → field catalog → action registry → default
  app. (The standalone CLI remains the taste item; this check does not.)
- **Importance becomes manifest-defined:** `SenderImportance` is email-shaped;
  each manifest maps its own importance signal (HubSpot: owner/amount/stage
  age) or omits it — E2 decides per the FieldCatalog.

**Load/edge (folded):**
- **Backfill vs LLM budget collision** (conf 9): 1k-object first sync ×
  classifier's 300 calls/hr window = ~700 degraded verdicts on the demo hero.
  Separate backfill budget, re-enrich queue for degraded items, "still
  enriching N items" in the shell. Reveal gate = hero view enriched.
- **Atomic persistence:** temp-file + rename, debounced saves, `.bak` of last
  good snapshot, fail-loud on corruption — spine, sessions, app-specs. Raw
  answers append-only JSONL (makes the SessionCorrupt rescue true).
- **API pagination:** paginate the connector-neutral workspace read path once
  managed source pages exceed the current bounded MVP limits.
- **Skeleton-mode authoring constraint (E8 acceptance rule):** every skeleton
  question declares a deterministic answer→spec mapping compilable with ZERO
  LLM calls; CI compiles the full tree mock-only. Otherwise degraded mode
  dead-ends.
- **`treeVersion` in session state:** resume across question-tree edits either
  re-maps or restarts-with-answers-preserved, explicitly.
- **Overlay deltas bind to stable view ids;** orphaned deltas drop VISIBLY
  into the spec sheet ("no longer applies").
- **Cost ceiling mechanism:** per-session dollar ceiling needs per-turn token
  accounting — new mechanism, not a resilient-classifier reuse. Named.
- **Gmail interview content:** "same loop repeats on Gmail" silently includes
  authoring a second full question tree. Counted in scope now.

**Ops (folded):**
- Centralize model IDs (dated model strings are hardcoded in classifier +
  generator; retirement degrades three paths at once, silently, because CI is
  mock-green). Degrade-rate counter + alert threshold; a test asserting
  primary-failure is VISIBLE, not just survived.
- Added tests: kill-mid-save atomicity chaos, corpus/spine shape-migration
  under Item, per-view partial render, DST/`dueWithinDays`, concurrent
  refinement-vs-revision writers, non-degenerate render asserts on goldens
  (spec passing the gate must not filter to zero rows on fixtures), API abuse.
- HubSpot OAuth callback route: `state` + PKCE + exact redirect-URI
  validation; tokens never in query logs. `actions[]` in compiled specs
  validates against the per-manifest registered enum, not a generic string.

# Design review additions (autoplan Phase 2, 2026-07-02)

Surface classification: **APP UI** (calm hierarchy, dense-readable, utility
language, minimal chrome, cards earn existence). Initial design completeness
for the NEW surfaces: 4/10.

## Interview screen anatomy (Pass 1)

```
┌ Morphic — interview: HubSpot ────────────────────────────────┐
│ step 3/8 · "what a real FDE asks next"        [Save & exit]  │ ← orientation
│                                                              │
│  QUESTION — one at a time, large type, form semantics        │ ← focus #1
│    └ agent follow-up (indented, muted, aria-live)            │
│  [ answer input — textarea/choices, 44px targets ]           │ ← focus #2
│  [Back]  [Skip — mark assumed]              [Continue →]     │
│                                              ┌───────────────┤
│                                              │ FDE's notes   │ ← spec-sheet
│                                              │ (builds live) │   rail ≥1024px
└──────────────────────────────────────────────┴───────────────┘
```

One question per screen (don't-make-me-think). The spec-sheet rail is the
trust engine: the user watches the FDE's understanding accumulate. Below
1024px the rail collapses to a "Notes (N)" disclosure.

## Generated app shell anatomy (Pass 1)

```
┌ Morphic — [App title from spec] · vendor badge ──────────────┐
│ [view tab 1] [view tab 2]        [refinement bar (NL)]       │
│ ┌ active ViewSpec render (list/board/calendar/table) ──────┐ │
│ │ vendor-neutral ItemCard: title · parties · due pill ·    │ │
│ │ evidence line · confidence dot · actions (spec.actions)  │ │
│ └───────────────────────────────────────────────────────────┘ │
│ [Everything else (N)] — persistent escape hatch              │
└──────────────────────────────────────────────────────────────┘
```

Hierarchy (Codex design voice, folded): **judgment console, not generated
dashboard.** Order: (1) what Morphic believes needs attention, (2) why —
evidence + confidence, visually dominant, (3) the safe action available now,
(4) the revise entry point. Tabs are secondary chrome; the default view leads
with the judgment list.

**ItemCard slot contract (vendor-neutral, folded from Codex):** object type ·
title · status · judgment (taxonomy label) · evidence line · confidence ·
next/safe actions · source ref · recency · owner/parties. Gmail maps
sender/subject into these slots; HubSpot maps deal/task/ticket fields. One
card grammar across connectors — no per-vendor card inventions.

## Reveal choreography (Pass 3)

Two beats, not instant: (1) interview completes → **editable spec sheet**
slides center — "here's what I understood about how you work," sections
editable inline before building (not a ceremonial transcript) → [Build my
app]; (2) skeleton shimmer assembles → app opens on the **evidence-backed
hero view** (the judgment list) with safe actions visible and a "revise this
app" entry point. Understanding first, app second — the trust moment IS the
demo.

State dignity rules (Codex, folded): skeleton-only mode must not read as
"the agent failed" — same visual register, quieter copy; partial HubSpot
scope shows exactly which views/actions are unavailable and why; invalid-spec
fallback visibly preserves the user's interview effort (answers intact,
default app labeled as such).

## Interaction state coverage (Pass 2)

| FEATURE | LOADING | EMPTY | ERROR | SUCCESS | PARTIAL |
|---|---|---|---|---|---|
| Interview step | agent "thinking…" shimmer, ≤5s then skeleton-question fallback | first-step intro copy (why this interview) | extraction fail → "let me ask that differently" re-ask | check + advance | resume banner "picking up where you left off" |
| Spec sheet | builds line-by-line as answers land | "your FDE's notes appear here" | — | full sheet + Build CTA | skipped steps shown "assumed — tap to fix" |
| App shell | per-view SkeletonCard | vendor EmptyState with action ("no deals match — widen this view") | invalid spec → default app + "couldn't build that yet" banner | populated views | one view fails → tab badge + inline error, others render |
| Vendor connect | OAuth redirect status | — | auth error banner + reconnect (mirrors Gmail T1) | "pulling your data" progress | ScopeMissing: named objects + re-consent CTA |

## Journey storyboard (Pass 3)

| STEP | USER DOES | FEELS | PLAN SPECIFIES |
|---|---|---|---|
| 1 | Connects vendor | mild risk | consent copy: what we read, what we never store |
| 2 | Answers q1-3 | curiosity | progress + "why we ask" microcopy |
| 3 | Gets follow-up specific to THEIR answer | "it's listening" — first magic | agent follow-up render, muted/indented |
| 4 | Mid-interview effort dip (steps 5-6) | impatience risk | notes rail visibly accumulating = payoff in sight; Skip allowed (assumed + marked) |
| 5 | Reveal | the whoa | two-beat choreography above |
| 6 | Next-morning first real use | trust forming | evidence lines + Everything else + edit-rate tracked |

Abandonment is the break risk: resume state + honest step count + ≤10 min
budget are load-bearing, not polish.

## AI-slop constraints (Pass 4)

- The interview is NOT a chatbot: question-first typography, structured form
  register, no chat bubbles stream. This is also the competitive
  differentiation vs chat-agents-with-MCP (CEO phase).
- Generated apps must not render as dashboard-card mosaics: layout from
  ViewSpec layouts, cards only where the card IS the item interaction.
- No purple gradients, no icon-in-circle grids, no centered-everything;
  shadcn/ui + existing tokens; color stays urgency/importance-only.

## Design system alignment (Pass 5)

No DESIGN.md — `/design-consultation` recommendation stands (open since
06-30). New shadcn primitives needed: `tabs`, `progress`, `textarea`
(`npx shadcn@latest add`). ItemCard, EmptyState, SkeletonCard, StatusBanner,
NLBar all generalize from existing components — no new vocabulary invented.

## Responsive + accessibility (Pass 6)

- ≥1024px: interview two-column (question + notes rail); app shell full tabs.
- <1024px: single column, notes collapsible, tabs horizontally scrollable,
  44px targets preserved (locked rule).
- Interview a11y: real form semantics (visible label per question — never
  placeholder-as-label), `aria-live=polite` for agent follow-ups and reveal
  beats, focus moves to each new question, Enter advances / Shift+Enter
  newline, answers never lost on navigation. Confidence never color-only
  (locked rule carries over).

## Design voices — folded contracts (both models converged, 2026-07-02)

These change E8/E9 build contracts, not just skin — decided now, not in a
polish pass:

1. **Interview interaction model PINNED: step rail + conversational inserts.**
   One skeleton question per screen; agent follow-ups render as depth INSIDE
   the step, never as added steps. **Progress = skeleton steps only ("step 3
   of 8")** — the bar never moves backwards when the agent asks a follow-up.
   Prior answers collapsed in the rail, tappable to revise. (Both voices; the
   per-step data model already implied it.)
2. **Sync-vs-reveal sequencing:** vendor sync starts at CONNECT and runs
   concurrently with the interview (the ~10 interview minutes hide sync
   latency). The reveal is gated on first-page-of-data-ready; if sync lags,
   reveal the spec sheet first ("here's what I understood — building now") as
   the bridge. The reveal never lands on an empty skeleton.
3. **Per-view compile validation (kills all-or-nothing):** each view in the
   app-spec validates independently; valid subset renders; a failed view
   renders as a placeholder tab — "Couldn't build this view — edit the answer
   behind it" — linking into the spec sheet. Full-fallback happens only at 0
   valid views, and the rescue shows the spec sheet with the failing part
   named + edit→recompile. Never hand back a default app as if the interview
   didn't happen. Each vendor manifest defines its default app.
4. **Refinements survive recompile:** NL-bar refinements persist as an
   ordered delta/overlay replayed after any answer-revision recompile, and
   are surfaced in the spec sheet as addendum entries. Silent wipe of user
   refinements is the data-loss failure mode; the overlay is an E9 data-model
   requirement.
5. **Spec sheet = the canonical revise surface.** Editable sections inline;
   every rendered answer tappable → edit → recompile. "Shareable" in v1 =
   EXPORT (markdown/image), not a hosted link (no auth/hosting in v1).
   Placement: after interview, before reveal, permanently reachable from the
   app shell.
6. **NL-bar verb scope:** default mutates the CURRENT view; "add a view…"
   appends a tab; every change reflects back into the spec sheet. One job,
   no ambiguity.
7. **Parameterized actions pattern:** add-note (text) and update-deal-stage
   (picker) collect params via an inline popover form off the ItemCard action
   button — optimistic + reconcile through the existing T7 machinery. New
   shadcn primitives needed: `popover`, `select`, `dialog`, `tabs`,
   `progress`, `textarea`.
8. **First-run framing screen:** the FDE sets the contract up front — "I'll
   ask about 8 questions, ~10 minutes; you can skip any" — before question 1.
9. **Generated text rules:** LLM-produced app titles and tab labels get a
   length cap, dedupe, and casing rule at compile time.
10. **Minimal app switcher:** post-E8 two apps exist (Gmail + generated
    HubSpot) — the success criterion itself. A minimal "which app am I in"
    switcher is v1 scope; the full multi-app registry stays in TODOS.
11. **Agent-thinking is legible:** "checking which deal fields you have…" —
    fills the 3-5s p99 turns and sells the FDE persona. Reduced-motion path
    for the reveal; `aria-live` on thinking/follow-ups; focus moves to each
    new question.
12. **Ordering:** shell design finalizes AFTER the E8-pre A2UI verdict — don't
    design against the wrong substrate.
13. **EmptyState gets context variants:** caught-up (queue triumph) ≠
    still-syncing (new app) ≠ filter-excludes-everything (generated view).
    Three copies specced, one component.

## Unresolved design decisions (Pass 7 → final gate)

| DECISION | IF DEFERRED |
|---|---|
| Brand moment: interview first screen is Morphic's only brand surface; no DESIGN.md, no visual identity (both voices: litmus 1 FAIL). Ties to /design-consultation. | brandless product demo |
| Typography: shadcn/system default vs brand typeface | "gave up on typography" signal ships |

# DX review additions (autoplan Phase 3.5, 2026-07-02)

Developer persona: the **connector author** — founder today, third-party (or
AI agent) at connector #3. TTHW analog: **time-to-hello-connector.** Current
state: no scaffold, no docs, contract only in planning docs → Red Flag tier.
Target: **1 agent-day to a read-only hello connector** against a mock vendor;
≤2 wks to production read-only (stated metric).

## Folded DX contracts (Codex DX voice + methodology)

1. **Progressive manifest levels — read-only connector must be Level 1-2
   only:** L1 objects/fields + default app; L2 runtime capabilities; L3
   taxonomy/prompts; L4 question tree; L5 safe actions. Taxonomy, tree, and
   actions are OPTIONAL for a read-only connector (engine defaults: generic
   recency/status taxonomy, auto-generated basic tree from field catalog).
   Without this, the ≤2-wk target is unrealistic and every author pays the
   full stack on day one.
2. **Teaching errors, stable codes:** manifest validation failures emit
   `M###`-coded, aggregated, copy-paste-searchable errors: path, what's
   wrong, did-you-mean, fix, docs link. The Error & Rescue Registry covers
   users; this covers authors.
3. **Public FieldCatalog reference** — the author-facing contract (field id,
   kind, label, object type, filter/sort/group support, display slot,
   missing-value rule, custom-field policy) documented separately from the
   runtime-zod internals. Authors never touch planner/renderer code.
4. **Magical moment:** `morphic dev --vendor mock` — keyless boot with a
   bundled mock vendor (fixtures + mock generators), interview runs, app
   renders. One command from clone to living app. This is the connector
   author's first-five-minutes; it also IS the CI harness (mock-pair
   discipline reused).
5. **MCP-adapter framing:** if E1's build-vs-adopt verdict favors MCP/unified
   APIs, connector authoring becomes "wrap existing capabilities into
   Morphic's manifest + app semantics," not "write a parallel stack." The
   author-facing pitch must beat "I'll just write an MCP server": manifest
   buys persistent app UX, evals, trust UI, and safe-action tiers for free.
6. **Upgrade contract:** compatibility matrix (engine N loads manifests
   N/N-1), deprecation warnings, fixture-based upgrade tests, migration
   notes per schema bump. Versions without a loader policy are decoration.
7. **Docs gate for connector #3** (deferred until #2 proves — listed so it
   doesn't evaporate): 10-min quickstart, minimal + full manifest reference,
   FieldCatalog reference, Ingest port guide (pagination/cursors), OAuth
   recipe with mock auth, taxonomy/prompt contract, question-tree cookbook,
   action safety-tier guide, error catalog, test checklist, versioning guide.

## DX consensus folds (both voices, 2026-07-02)

1. **NEW TASK E-M (P1, between E1 and E2): the manifest gets an owner.** One
   zod schema for the WHOLE manifest, one complete annotated
   `manifest.example.json` (Gmail's own — it must become config #1 anyway),
   one loader, one validation entry point. E2-E5 fill the contract in; they
   no longer each define their slice. Schema reference docs GENERATED from
   the zod, never hand-written.
2. **Manifest tiers = the progressive ramp (merged L1-L5 / Tier 0-3):**
   Tier 0 objects/fields+auth → browseable default app renders; Tier 1
   +taxonomy → judgment views; Tier 2 +actions; Tier 3 +question tree →
   interview. Per-section omission defaults documented (untaxonomied vendor
   gets generic recency/status defaults; treeless vendor gets an
   auto-generated basic tree). Read-only connector = Tier 0 ONLY, or the
   2-week metric is fiction.
3. **Validation CLI reclassified: core, not taste (cross-model consensus).**
   `npm run manifest:check <vendor>` = zod parse + referential integrity +
   deterministic tree compile (mock) + prompt-placeholder check vs
   FieldCatalog. Thin wrapper over validation E-M/E2-E5 build anyway.
   Removed from the gate's taste list.
4. **Code/config boundary pinned:** manifest = declarative JSON; connector =
   code module exporting `{ ingest, executors, capabilityCheck }` keyed by
   names the JSON declares; cross-seam referential check at load (executor
   named in JSON with no code export = boot failure naming it).
5. **Author-error contract:** `M###` stable codes; vendor + file + JSON path
   + expected/got + one-line remedy + docs link; aggregated not first-fail.
   Author-error appendix added to the Error & Rescue Registry (connector
   yields item missing declared field; taxonomy label outside declared set;
   executor mismatch).
6. **Docs as deliverables, timed where content is free:** authoring guide v1
   = E7 EXIT CRITERION (written while HubSpot pain is fresh); schema ref
   generated at E-M; `src/ingest/types.ts` port comments rewritten
   vendor-neutral at E2. Full connector-#3 doc list deferred until #2 proves
   (recorded in DX additions above).
7. **E7 metric integrity:** HubSpot time-to-connector is confounded (founder
   builds engine + connector simultaneously). Retro splits engine-work vs
   repeatable connector-work; connector #3 clean-room (docs + scaffold only)
   is the real measurement.
8. **Escape-hatch column** (overridable / omittable / fixed) in the manifest
   schema table. Prefilter becomes manifest-supplied predicate with engine
   default (today's is email-shaped). Sync caps (90d/1k) manifest-tunable.
   Layouts stay engine-fixed — stated as a boundary, not a missing hatch.
9. **Upgrade policy sentence now, machinery later:** engine supports
   manifestVersion N and N-1 for one release; validation error names the
   migration. Naming glossary in the schema doc; one Action* family renamed
   at E4 while cheap.
10. **Proof-bar guardrail:** CI check — PRs labeled `connector:*` may touch
    only `src/connectors/<vendor>/` + manifest files. Locked decision 4
    becomes enforced, not honor-system. Every connector ships recorded
    fixtures + a mock port (mock-pair discipline extended as requirement).

## Connector-author journey (9 stages)

| Stage | Today (plan) | Gap → fix |
|---|---|---|
| Discover | n/a (private repo) | n/a v1 |
| Evaluate | planning docs | MCP-adapter pitch (fold 5) |
| Install | clone + npm i | fine |
| Hello connector | undefined | scaffold + mock vendor (fold 4) — P1 |
| Integrate | manifest L1-L2 | progressive levels (fold 1) |
| Debug | boot-time referential check | teaching errors (fold 2) |
| Upgrade | versions named | loader policy (fold 6) |
| Scale | capability negotiation | covered (eng folds) |
| Migrate | regenerate-from-answers | covered (eng folds) |

## Empathy narrative (connector #3 author, first person)

"I clone the repo, run `morphic dev --vendor mock`, and something renders —
good, I trust it. I copy `manifests/mock/` to `manifests/zendesk/`, fill in
objects and fields from the FieldCatalog reference, and boot. It fails loud:
`M102: taxonomy.labels references object 'ticket' — not declared in objects`.
Fixed in a minute because the error told me where and what. I skip taxonomy
and the question tree entirely — Level 1 gives me a default app over my
objects. Read-only Zendesk views render against my sandbox by day two. The
interview and judgment layer come later, from the cookbook, when I want
them." — That narrative is the DX bar; every folded contract above exists to
make one of its sentences true.

## DX voices — connector-author folds (both models converged, 2026-07-02)

The "developer" here is the CONNECTOR AUTHOR (founder now, third parties
later). Both DX voices scored getting-started NO and docs NO. Folds (all →
fde-engine.md E-M / E7):

1. **Manifest = one owned artifact (F0/F4):** new task E-M before E2 — single
   zod schema + annotated `manifest.example.json` (Gmail as config #1) + loader
   + validation entry. E2-E5 fill the contract instead of each inventing a
   slice. Manifest = declarative JSON; connector = code module `{ ingest,
   executors, capabilityCheck }` keyed by names the JSON declares.
2. **Validation CLI reclassified taste→core (F6):** `npm run manifest:check
   <vendor>` = zod + referential integrity + mock-compile the tree + prompt
   placeholder check. The author's 30-second feedback loop; thin wrapper over
   validation E-M builds anyway.
3. **Manifest tiers (F3):** Tier 0 objects/fields+auth → browseable app; Tier 1
   +taxonomy → judgment; Tier 2 +actions; Tier 3 +question tree → interview.
   Read-only connector = Tier 0 only, keeps the ≤2-week target real.
4. **Teaching errors (F7):** `ManifestValidationError` carries M###-code +
   vendor + file + JSON path + expected/got + one-line remedy + docs link.
   Not raw zod.
5. **Docs are deliverables (F8):** connector authoring guide = E7 exit
   criterion (write it while HubSpot pain is fresh); schema reference generated
   FROM the zod schema, not hand-written.
6. **Honest metric (F2/F11):** E7 splits "engine work vendor #2 forced" from
   "connector work #3 repeats"; connector #3 clean-room from docs+scaffold is
   the real test. CI guardrail: `connector:*`-labeled PRs touch only
   `src/connectors/<vendor>/` + manifest — enforces the zero-core-change proof
   bar (locked decision 4).
7. **Escape-hatch clarity (F9):** manifest schema doc gets an
   overridable/omittable/fixed column; prefilter becomes manifest-supplied
   predicate + engine default; initial-sync cap tunable per vendor; fixed
   layout set stated as a boundary.

## Decision Audit Trail

| # | Phase | Decision | Class | Principle | Rationale | Rejected |
|---|-------|----------|-------|-----------|-----------|----------|
| 1 | CEO | Mode = SELECTIVE EXPANSION | Mechanical | autoplan | plan is enhancement of locked system | EXPANSION/HOLD |
| 2 | CEO | Premise gate = office-hours D5 answers (same 5 premises) | Gate | — | user confirmed hours ago; no re-ask | re-prompting |
| 3 | CEO | Approach = Hybrid (user D6) | Gate | — | user chose at office-hours | re-litigating |
| 4 | CEO | Accept A2UI spike (E8-pre) | Auto | P2,P4 | blast radius of E8, <1d CC, reuse-over-build | hand-roll shell first |
| 5 | CEO | Accept spec-sheet artifact (E8+) | Auto | P1,P2 | <1d CC, trust + reveal moment | defer |
| 6 | CEO | Manifest validation CLI | TASTE | — | new surface; founder call at gate | — |
| 7 | CEO | Defer multi-app / interview-memory / template gallery → TODOS | Auto | P3 | outside v1 blast radius | scope creep |
| 8 | CEO | `src/elicit/` + `src/appspec/` module placement | Auto | P5 | parallel to existing layout, explicit | extending viewspec in place |
| 9 | CEO | Question tree lives in vendor manifest (JSON) | Auto | P5 | one vendor contract, config not code | separate config system |
| 10 | CEO | compile() = pure function | Auto | P5,P1 | evalability; golden transcripts | stateful compiler |
| 11 | CEO | Feature-flag /interview until v0 bar | Auto | P6 | ship engine refactor without exposing WIP | branch-parking |
| 12 | CEO | `specVersion` field in AppSpec from day 1 | Auto | P1 | schema is the contract; migrations someday | unversioned |
| 13 | CEO | Raw REST for HubSpot (no SDK) | Auto | P4,P5 | matches google-api.ts pattern | SDK dependency |
| 14 | CEO | Extract backoff.ts → shared lib when HubSpot lands | Auto | P4 | DRY, second consumer exists | copy-paste |
| 15 | CEO | Fold F3: v0 bar = "not buildable in vendor's native editor"; enrichment = demo hero | Auto | P1 | pitch-artifact gap named by CEO voice | view-count bar |
| 16 | CEO | Fold F4: competitive section added ("why not Claude+MCP?") | Auto | P1 | zero competitors were named in plan | omission |
| 17 | CEO | Fold F5: E1 output must contain build-vs-adopt verdict on MCP/unified-API connectors | Auto | P4 | commodity layer may erase connector work | hand-roll by default |
| 18 | CEO | Fold F6: post-generation edit-rate success criterion | Auto | P1 | schema-validity alone doesn't measure "right app" | validity-only metric |
| 19 | CEO | Fold F9: target-user + pricing hypothesis deadline = v0 bar day | Auto | P6 | open-ended "revisit" never lands | undated |
| 20 | CEO | Fold F10: design.md T-checkboxes synced to git; decision provenance mirrored in repo | Auto | P5 | canonical plan showed stale state | stale doc |
| 21 | Design | Skip inline mockup/board loop; dual voices instead | Mechanical | autoplan | aesthetics → gate; /design-shotgun later | board session |
| 22 | Design | Interview model pinned: step rail + conversational inserts; progress = skeleton steps only | Auto | P5 | both voices converged; data model implied it | chat-log UI |
| 23 | Design | Sync starts at connect; reveal gated on first data; spec-sheet bridge | Auto | P1 | reveal must not land empty (critical) | sync-after-compile |
| 24 | Design | Per-view compile validation + placeholder tab; dignified 0-view rescue via spec sheet | Auto | P1 | all-or-nothing wastes 10-min interviews | full fallback only |
| 25 | Design | Refinements persist as replayable overlay across recompiles | Auto | P1 | silent wipe = data-loss UX (E9 contract) | recompile-wins |
| 26 | Design | Spec sheet = canonical revise surface; shareable = export in v1 | Auto | P5,P1 | one control surface; no hosted links single-user | ceremonial artifact |
| 27 | Design | Judgment-console hierarchy; ItemCard slot contract; param-action popover; framing screen; text rules; app switcher; EmptyState variants; legible thinking + reduced-motion | Auto | P1,P5 | both-voice structural folds (see Design voices section) | generic shell |
| 28 | Eng | v0 bar corrected: E1→E2+E5→E8 + E3 taxonomy in v0 | Auto | P1 | plan contradicted itself; dashboard-only proves nothing | "E1 alone" claim |
| 29 | Eng | 12 Codex hardening folds (append-only answers, capability negotiation, overlay conflict semantics, lazy enrichment, write confirm+audit, OAuth PKCE, version story, injection fixtures) | Auto | P1,P5 | security NO + perf NO verdicts demanded them | banner-only/static-manifest |
| 30 | Eng | Raw-REST demoted to spike-default; E1 verdict criteria pinned | Auto | P4 | pre-deciding weakened build-vs-adopt | pre-committed REST |
| 31 | Eng | Server hardening P1 before E1 (bind localhost, CORS origin, bearer token) | Auto | P1 | CRITICAL conf-10: LAN-exposed CRM data + writes | ship as-is |
| 32 | Eng | Real-model eval job + prompt-contract snapshots; E3 merge gates on it | Auto | P1 | CI gate is mock-only; central mitigation was hollow | mock-only gate |
| 33 | Eng | FieldCatalog runtime-zod design for E5 + Gmail conformance test; spine composite keys + snapshotVersion; background sync worker task; manifest referential check = correctness | Auto | P1,P5 | code-verified: E5 touches 5 modules; silent fresh-start wipes data | config-swap assumption |
| 34 | DX | NEW task E-M: manifest schema + example + loader + check CLI as one owned artifact | Auto | P1,P5 | both voices: 4 tasks each inventing a slice of one contract | slice-per-task |
| 35 | DX | Validation CLI reclassified taste→core (cross-model consensus) | Auto | P1,P3 | author loop 30s vs 5min × hundreds; thin wrapper over existing validation | defer to gate |
| 36 | DX | Manifest tiers 0-3; code/config boundary; M### teaching errors; docs as E-M/E7 deliverables; E7 clean-room metric; escape-hatch column; N/N-1 policy; connector CI guardrail | Auto | P1,P5 | consensus folds (see DX section) | full-stack-day-one authoring |
| 37 | Gate | UC1 FLIPPED by founder: E8 hard-gated on 5 manual FDE sessions | Founder | — | both-model challenge accepted | build-first |
| 38 | Gate | UC2 KEPT by founder: parallel Gmail + engine tracks, nothing frozen | Founder | — | founder bets agent throughput; both models advised freeze | single-track |
| 39 | Gate | UC3 KEPT by founder: engine-first positioning; workflow framing stays an example | Founder | — | platform conviction over narrower story; both models advised workflow-first | workflow-first story |
| 40 | Gate | Taste accepted: monetization deadline = v0-day; /design-consultation queued before E8 UI | Founder | — | as recommended | buyer-now / no-consult |

## REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 1 (via /autoplan) | clean | 6 proposals: 2 accepted, 3 deferred, 1 resolved-core; 10 folds; eureka logged; 3 user challenges → gate |
| Codex Review | `/codex` (outside voices ×4) | Independent 2nd opinion | 4 | issues_found→folded | CEO 9 / Design 9 / Eng 12 / DX 8 concerns — all folded or gated |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 (via /autoplan) | clean | 30+ findings incl. 2 CRITICAL (LAN-exposed server; mock-only CI gate) → P1 tasks; v0-path contradiction fixed |
| Design Review | `/plan-design-review` | UI/UX gaps | 1 (via /autoplan) | clean | 4/10 → 8/10; 28 contracts folded; litmus: brand FAIL → /design-consultation queued |
| DX Review | `/plan-devex-review` | Developer experience | 1 (via /autoplan) | clean | 3/10 → 7.4/10; TTHW Red-Flag → 1-agent-day target; E-M task created |

- **CODEX:** ran in all four phases (embedded-content prompts after sandbox failures); sharpest contributions: workflow-first 10x reframe, manifest overload, write-action hardening, progressive manifest levels.
- **CROSS-MODEL:** both models independently caught the v0-path contradiction and reclassified the validation CLI; 3 direction challenges reached the founder gate — UC1 flipped (E8 hard-gated on 5 manual FDE sessions), UC2 kept (parallel tracks, founder bet), UC3 kept (engine-first story, founder bet).
- **VERDICT:** CEO + ENG + DESIGN + DX CLEARED — plan locked 2026-07-02 at the final gate; ready to implement. Build order: T-E1 server hardening → E1 spike (with build-vs-adopt verdict) + 5 validation sessions (E8 gate) → E-M manifest → E2-E5 → E8-E10. 34 aggregated tasks (14 P1).

Current open MVP decisions are tracked in
[mvp-architecture.md](mvp-architecture.md).
