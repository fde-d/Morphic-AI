# Morphic: YC Product Thesis and System Architecture

Status: POSITIONING EXPLORATION, July 2026. It is not the current MVP source of
truth.

**Superseded for MVP architecture (founder, 2026-07-13):** HubSpot revenue
operations is not the primary MVP connector or required use case. The MVP is
connector-agnostic; see [mvp-architecture.md](mvp-architecture.md). The HubSpot
wedge below remains a product-positioning option until the founder chooses a
clear initial use case.

This document deliberately narrows the initial customer and use case while
preserving the larger engine architecture already present in the repository.
It describes the company we should pitch, the product we should demo, and the
production system we would build after validation. It does not claim that every
production component below is already implemented.

## Founder insight: where Morphic came from

Morphic began with a problem observed firsthand on the observability team at
Interac. The team supported different product teams by building custom
dashboards in Splunk and Dynatrace. Each product team cared about different
signals: latency, errors, transaction flows, or a specific operational view.
The underlying tools contained the data, but their standard interfaces did not
match how each team needed to work.

The repeated process was:

1. Meet with a product team.
2. Understand its role, goals, risks, and operating workflow.
3. Translate those requirements into queries and dashboards.
4. Maintain the interface as the team's needs changed.

That was effectively a human forward-deployed engineering service inside the
company. The original insight behind Morphic was that this loop could become
software: an agent could understand a team's operational context, compile it
into the right interface, and keep that interface synchronized with changing
needs.

The current Morphic thesis is not a separate idea. It is the productized form
of that original insight:

> **Operational systems contain the data, but teams still need specialists to
> turn that data into software shaped around their decisions. Morphic automates
> the specialist's interview, judgment, interface-building, and refinement
> loop.**

## The decision

**Do not pitch Morphic as a generic AI app builder or as a better Gmail inbox.**

Pitch Morphic as:

> **The AI operations engineer for small B2B sales teams. Morphic interviews a
> team, connects to HubSpot, and generates a persistent revenue workspace that
> finds stalled deals, missing follow-ups, and overdue work, then lets the team
> take approved actions from one place.**

The long-term company is still larger: Morphic turns rigid SaaS products into
software shaped around each team's actual workflow. HubSpot revenue operations
is the initial wedge because the pain is valuable, the data is structured, the
buyer is identifiable, and an improvement can be measured in recovered deals
and saved operating time.

This is a go-to-market wedge, not a departure from the Interac insight. At
Interac, the operational questions were "Which services are slow?" and "Where
are transactions failing?" In HubSpot, they are "Which deals are stalled?" and
"Which follow-ups are being missed?" In both cases, a generic system holds the
records while a specialist manually converts team-specific definitions into a
useful operating interface.

Gmail remains useful as connector #1 and as proof that Morphic can classify
unstructured work, explain its judgment, and execute safe actions. It should not
be the lead story in the YC application.

## YC-ready explanation

### What does the company make?

Morphic turns HubSpot into a custom operating system for each sales team. A
founder or sales lead connects their account and completes a short interview;
Morphic then creates a live workspace showing what needs attention and why,
with safe actions such as creating a task, adding a note, or updating a deal.

The long-term platform applies the same process to any operational system,
including support, commerce, and observability tools.

### Founder story for the YC application

> I got the idea while working on the observability team at Interac. Different
> product teams came to us because tools like Splunk and Dynatrace had the data
> but not the operational view they needed. We would interview each team,
> understand what they cared about, build a custom dashboard, and maintain it as
> their workflow changed. I realized this was a repeatable forward-deployed
> engineering loop that software could automate. Morphic interviews a team and
> turns the data in its existing tools into a persistent, role-specific
> application. We are starting with revenue teams on HubSpot, where the same
> problem appears as stalled deals, missed follow-ups, and manually maintained
> pipeline views.

### The customer

- Initial buyer: founder or Head of Sales at a 5-50 person B2B company.
- Initial user: founder-led seller, account executive, or first sales manager.
- Qualification: already uses HubSpot, has meaningful pipeline, and does not
  have a full-time RevOps engineer.
- Acute moment: pipeline review is manual, follow-ups are missed, or the team is
  maintaining spreadsheets beside the CRM to understand what to do next.

### The problem

HubSpot stores the truth but does not understand how a particular team operates.
Its records, filters, and dashboards show what exists; they do not reliably tell
the user what needs attention, why it matters, and what action is safe to take.
Customizing that operating layer normally requires a RevOps hire, a consultant,
or recurring manual work by the founder.

### The product experience

1. Connect HubSpot.
2. Morphic asks a ten-minute operating interview: sales motion, stages,
   follow-up expectations, risk signals, ownership, and review cadence.
3. It reads the team's objects and enriches them with team-specific judgments
   such as `stalled_deal`, `missing_follow_up`, and `overdue_task`.
4. It generates a persistent workspace with role-specific views and a daily
   action queue.
5. Every judgment shows evidence and confidence. Every write is a registered,
   previewable action with confirmation and an audit trail.
6. The user refines the workspace in natural language; the saved application
   updates without generating or deploying arbitrary code.

### The demo story

Use one concrete outcome, not a tour of engine features:

> A founder connects a HubSpot sandbox. Morphic asks how the team defines a
> stalled opportunity and when follow-up is expected. It generates a "Revenue
> leaks" workspace containing three evidence-backed queues: stalled deals,
> overdue tasks, and contacts awaiting follow-up. The founder opens one deal,
> sees the evidence, creates a follow-up task, and saves the workspace. Changing
> one interview answer immediately recompiles the app.

The generated view must contain judgment that a HubSpot user could not recreate
with native filters in ten minutes. A generic dashboard is not a sufficient
demo.

### Why now

- SaaS APIs and connector standards make vendor data and actions increasingly
  accessible.
- Models can now extract structured intent and produce schema-constrained
  outputs reliably enough to sit inside a bounded compiler.
- Small teams have adopted many systems but still cannot afford the people who
  configure those systems around their business.
- AI makes interface generation cheap; the newly valuable layer is trustworthy
  business judgment, persistence, and safe execution.

### Why Morphic can win

The moat is not generating a dashboard. A chat agent can imitate that once.
Morphic compounds four assets:

1. **Operating interviews:** the questions, answers, edits, and accepted apps
   that reveal how real teams work.
2. **Outcome-linked judgment:** vendor-specific taxonomies and evaluations for
   identifying work such as stalled deals and missed follow-ups.
3. **Trust runtime:** evidence, confidence, schema validation, registered
   actions, idempotency, confirmations, and audit history.
4. **Capability contracts:** versioned manifests that let one engine safely
   read, interpret, render, and act across vendors.

The founder has experienced the manual version of this workflow from the
specialist side: requirements discovery, operational interpretation, dashboard
construction, and ongoing maintenance for multiple internal teams. That makes
the product's interview-first architecture a response to observed work rather
than a generative-UI feature invented in isolation.

The compounding loop is: more teams -> better interview patterns and eval data
-> better generated workspaces -> faster activation and higher retention.

### Competitors and substitutes

The YC application asks directly: who are your competitors, and what do you
understand that they don't? The honest map has four groups.

1. **What teams do today (the real competitor):** the founder runs pipeline
   review by hand, maintains spreadsheets next to HubSpot, or pays a fractional
   RevOps consultant ($2-8k/month) to configure dashboards and hygiene
   automations. This substitute is expensive, slow to change, and disappears
   when the consultant leaves.
2. **AI app builders (Retool, Glide, Lovable, Bolt):** they generate arbitrary
   UI or code and assume the user already knows what to build. The output is
   unbounded, unaudited, and unmaintained. Morphic starts from the interview,
   compiles into a schema-validated spec, and every write is a registered safe
   action — the team never has to be its own product manager or reviewer.
3. **RevOps AI copilots (Clari, Gong, Momentum, Attention, Scratchpad):** they
   ship one opinionated workflow for every customer — the same one-size-fits-all
   problem HubSpot already has, at a higher price point aimed at larger teams.
   Morphic generates a different application per team from that team's own
   definitions of stalled, overdue, and at-risk.
4. **HubSpot's native AI (Breeze):** the vendor's incentive is to keep every
   customer inside one generic UI and one ecosystem. Morphic is structurally
   cross-vendor: the same engine that shapes HubSpot today shapes Zendesk and
   Splunk tomorrow, and the interview corpus compounds across all of them.

What we understand that they don't: **interface generation is now a commodity;
the durable asset is the operating context.** Any agent can render a dashboard
once. Almost nobody is building the interview that extracts how a specific team
defines its work, the eval-backed judgment layer that applies those definitions
with evidence and confidence, and the safe-action runtime that makes the result
trustworthy enough to keep connected to live revenue data. That is the part the
human forward-deployed engineer actually gets paid for, and it is the part
Morphic automates.

### Market size

- HubSpot reports roughly 250,000 paying customers, overwhelmingly SMBs — the
  exact segment that cannot afford a RevOps hire.
- At $500/month per workspace, 1% of that base is a ~$15M ARR business on the
  first connector alone; 5% is ~$75M ARR.
- The priced-against substitute (fractional RevOps at $2-8k/month) suggests the
  price has headroom, not risk, once value is proven.
- The engine thesis is the real ceiling: every vertical SaaS system with data,
  an API, and teams who need a specialist to shape it (support, commerce,
  observability) is the same product with a different manifest.

### Business model hypothesis

Start at **$500 per workspace per month for up to ten users**, with hands-on
onboarding. This is a hypothesis to test, not a settled price. It is positioned
against fractional RevOps work and missed pipeline, not against a low-cost email
client. Later pricing can become a base workspace fee plus active seats and
automation usage.

### Distribution hypothesis

Founder-led sales should begin with teams already expressing the pain:

- small B2B founders running pipeline reviews themselves;
- first sales leaders inheriting an inconsistently configured HubSpot account;
- HubSpot consultants and agencies that repeatedly build similar operating
  views for clients.

The first offer is a free "revenue leak audit" using a sandbox or exported
sample. The conversion event is not interest in AI; it is asking to keep the
generated workspace connected to live data.

## Product boundary

### V0 must do

- One organization and one HubSpot connection.
- Incrementally sync contacts, companies, deals, tasks, and tickets.
- Run deterministic rules before model enrichment.
- Conduct and resume a structured operating interview.
- Compile interview answers into a versioned `AppSpec`.
- Render at least three useful layouts: list, board, and table.
- Show evidence and confidence for generated judgments.
- Support registered safe writes with preview, confirmation, idempotency, and
  audit history.
- Allow natural-language refinement without arbitrary code generation.
- Fall back to a valid default workspace if generation fails.

### Explicitly not V0

- A general-purpose internal tool builder.
- Arbitrary React or backend code generation.
- Cross-vendor joins.
- A connector marketplace.
- Autonomous destructive actions.
- Custom user-authored components.
- Enterprise RBAC, on-premise deployment, or complex workflow automation.
- Five or ten connectors before HubSpot retention is proven.

### Expansion path back to the original vision

Expansion follows repeated operational workflows, not a race to accumulate
connectors:

1. **Revenue operations:** HubSpot workspaces for pipeline risk and follow-up.
2. **Support operations:** Zendesk workspaces for escalation risk, unanswered
   tickets, and SLA breaches.
3. **Observability operations:** Splunk or Dynatrace workspaces generated from a
   team's services, reliability goals, transaction flows, and incident process.

Observability remains a natural future vertical and the source of founder
insight. It is not the first commercial wedge because enterprise access,
security review, and sales cycles make it slower to validate than HubSpot.

## How the original workflow maps to the product

| Manual workflow observed at Interac | Morphic product capability | Architecture boundary |
|---|---|---|
| Meet each product team | Guided operating interview | Elicitation engine |
| Learn its role, goals, and risks | Persist structured answers and bounded follow-ups | Interview session and answer store |
| Inspect data in Splunk or Dynatrace | Connect and normalize vendor data | Connector and canonical item spine |
| Decide which signals matter | Apply team-specific rules and model judgment | Enrichment taxonomy |
| Translate requirements into dashboards | Compile intent into a persistent application | Deterministic `AppSpec` compiler |
| Build queries and visual layouts | Resolve fields into trusted views | Planner and renderer |
| Update dashboards when needs change | Revise answers or use natural-language refinement | Versioned `AppSpec` lifecycle |
| Avoid unsafe operational changes | Restrict writes to reviewed capabilities | Safe action registry and audit log |

## Logical architecture

```mermaid
flowchart LR
    U["User"] --> W["Web application"]
    W --> API["Application API"]

    subgraph Intent["Intent plane"]
        Interview["Hybrid interview"] --> Answers["Versioned answers"]
        Answers --> Compiler["Deterministic AppSpec compiler"]
        Compiler --> AppSpec["Validated AppSpec"]
    end

    subgraph Data["Data plane"]
        Connector["Vendor connector"] --> Sync["Incremental sync"]
        Sync --> Spine["Canonical item spine"]
        Spine --> Enrich["Rules plus model enrichment"]
        Enrich --> Spine
    end

    subgraph Runtime["Application runtime"]
        AppSpec --> Planner["Query and view planner"]
        Spine --> Planner
        Planner --> Renderer["Trusted component renderer"]
        Renderer --> Actions["Safe action runtime"]
        Actions --> Connector
    end

    API --> Interview
    API --> Connector
    API --> Renderer
    Manifest["Versioned vendor manifest"] --> Connector
    Manifest --> Enrich
    Manifest --> Interview
    Manifest --> Compiler
    Manifest --> Actions
```

The architecture separates four contracts:

1. `VendorManifest` describes what a connector can read, how objects are
   classified, which fields can be queried, what questions are relevant, and
   which actions are safe.
2. `Item` is the canonical, vendor-neutral record stored in the data spine.
3. `AppSpec` is the versioned output of the interview compiler and the input to
   the renderer.
4. `ActionDefinition` is the only path to vendor writes.

Models may propose structured values inside these contracts. They do not write
code, query the database directly, or call vendor APIs directly.

## Production deployment

Keep the first production system deliberately boring: one TypeScript codebase,
one relational database, one background worker, and managed infrastructure.

```mermaid
flowchart TB
    Browser["React web app"] --> API["TypeScript API service"]
    API --> DB[("PostgreSQL")]
    API --> Queue["Postgres job queue"]
    Worker["Sync and enrichment worker"] --> Queue
    Worker --> DB
    Worker --> Composio["Composio managed toolkits"]
    API --> Composio
    API --> Models["Model gateway"]
    Worker --> Models
    API --> Obs["Logs, metrics, traces"]
    Worker --> Obs
```

### Deployable units

- **Web:** React, TypeScript, Vite, shadcn/ui, and Tailwind. It owns connection
  onboarding, interview, generated workspace, evidence display, and action
  confirmation.
- **API:** TypeScript service for authentication, tenant authorization,
  AppSpec compilation, querying, action requests, and server-sent job status.
- **Worker:** the same repository and domain packages, running connector sync,
  enrichment, scheduled refresh, retries, and notifications out of process.
- **PostgreSQL:** source of truth for tenants, connections, canonical items,
  judgments, interviews, app specs, action runs, cursors, and audit events.
- **Job queue:** begin with a PostgreSQL-backed queue. Add Redis or a dedicated
  broker only after measured throughput or latency requires it.
- **Model gateway:** one internal interface for extraction, classification, and
  follow-up generation, with provider isolation, budgets, schemas, retries, and
  redaction.

Do not begin with microservices, Kafka, Kubernetes, a vector database, or an
event-sourcing platform. The domain boundaries should be clean packages; the
runtime can remain a modular monolith until scale creates a specific bottleneck.

## Core modules and ownership

| Module | Owns | Must not own |
|---|---|---|
| Identity | users, organizations, sessions, roles | vendor tokens |
| Connections | OAuth lifecycle, encrypted credentials, capability checks | UI policy |
| Connectors | vendor reads/writes, mapping, cursors, rate limits | product taxonomy |
| Manifest | object, field, taxonomy, question, and action contracts | executable business flow |
| Spine | canonical items and source references | full Gmail bodies or arbitrary secrets |
| Enrichment | rules, model classification, evidence, confidence, evals | direct vendor writes |
| Elicitation | interview sessions, steps, answers, adaptive follow-ups | rendering components |
| App compiler | pure answers-to-AppSpec compilation and validation | API calls or persistence |
| Renderer | trusted layouts and interaction states | arbitrary generated code |
| Action runtime | authorization, validation, preview, idempotency, execution | undeclared actions |
| Evaluation | frozen corpora, transcript fixtures, quality gates | production mutation |
| Observability | metrics, traces, audit events, operator diagnostics | customer-facing business logic |

## Minimum data model

| Table | Purpose | Important fields |
|---|---|---|
| `organizations` | tenant boundary | `id`, `name`, `plan`, `created_at` |
| `users` | product identities | `id`, `email`, `name` |
| `memberships` | tenant authorization | `organization_id`, `user_id`, `role` |
| `vendor_connections` | one installed capability | `vendor_id`, encrypted token reference, scopes, status |
| `sync_cursors` | resumable incremental reads | connection, object type, cursor, last success |
| `items` | canonical vendor records | tenant, vendor, object type, source id, neutral slots, JSON payload |
| `classifications` | judgment history | item, taxonomy version, label, evidence, confidence, model/rule version |
| `interview_sessions` | resumable elicitation | tenant, vendor, state, budget, question-tree version |
| `interview_answers` | compiler source of truth | session, step id, answer JSON, revision |
| `app_specs` | persistent generated apps | tenant, schema version, spec JSON, active version |
| `action_runs` | safe write lifecycle | action, target, params, preview, idempotency key, state, result |
| `audit_events` | immutable security trail | actor, event type, target, timestamp, metadata |

Use tenant identifiers in every business table and enforce them at both the
repository layer and database policy layer. Store vendor-specific fields in
validated JSON only where the neutral item model does not cover them.

## Critical runtime flows

### 1. Connect and sync

1. User authorizes HubSpot with the minimum required scopes.
2. Connection service encrypts credentials and records granted capabilities.
3. Worker pulls each declared object type using its saved cursor.
4. Connector maps vendor records into validated canonical `Item` objects.
5. Upsert is idempotent on tenant, vendor, object type, and source record id.
6. Enrichment runs deterministic manifest rules first, then the model only for
   unresolved or ambiguous items.
7. New classifications store label, evidence, confidence, and version lineage.

### 2. Interview and compile

1. The manifest selects the base question tree for the vendor and use case.
2. Required skeleton questions guarantee coverage; the model may ask bounded
   follow-ups within a step.
3. Each answer is validated and persisted by step id, so the interview resumes
   safely and revisions are explicit.
4. A pure compiler maps the latest answers plus manifest capabilities to an
   `AppSpec` containing title, views, actions, navigation, and schema version.
5. Zod validates the result. Invalid output gets one repair attempt, then the
   product renders the vendor's default workspace with an honest warning.

### 3. Render and refresh

1. API loads the active `AppSpec` and resolves each view against its manifest
   field catalog.
2. Query planner creates parameterized tenant-scoped database queries.
3. Renderer maps the spec only to registered UI components.
4. Item updates refresh the view; the app definition itself remains stable.
5. Natural-language edits create a new spec version, never mutate the last
   known-good version in place.

### 4. Execute an action

1. UI requests a preview for a manifest-declared action.
2. API checks tenant membership, connection scope, target existence, action
   safety tier, and parameter schema.
3. User confirms the preview unless the action is explicitly pre-approved.
4. Runtime writes an `action_run` with a unique idempotency key before calling
   the connector executor.
5. Worker or API performs the vendor write, records the result, and refreshes
   the affected item.
6. Every attempt, failure, and retry is visible in the audit history.

## Reliability and degraded behavior

- Vendor rate limit: exponential backoff with jitter, persisted retry state,
  and a visible last-successful-sync time.
- Expired OAuth: stop writes, preserve the last workspace, and prompt re-auth.
- Model unavailable: deterministic rules and interview skeleton continue; no
  existing app disappears.
- Invalid classification: quarantine the verdict, not the source item.
- Invalid AppSpec: render the last known-good or vendor default spec.
- Duplicate job or request: idempotent upsert/action key prevents duplicate
  effects.
- Partial connector outage: show affected object types and stale-data status.

## Security and privacy

- Encrypt OAuth credentials with a managed key; never place tokens in ordinary
  application rows, logs, or client storage.
- Request the smallest vendor scopes and check granted capabilities at runtime.
- Persist only the minimum source data required for the workspace. Preserve the
  current Gmail invariant: full email bodies are transient and never stored.
- Treat all vendor text as untrusted prompt input. It may influence structured
  classification fields but can never select tools or actions.
- Validate all model output and manifest data at trust boundaries.
- Require preview and confirmation for writes in V0; destructive actions are
  absent from the manifest.
- Maintain immutable audit events for authentication, connection changes,
  AppSpec changes, and action execution.
- Support tenant-scoped export, deletion, token revocation, and retention rules.

## Evaluation and product metrics

### Model and system gates

- Per-taxonomy recall and precision on frozen vendor corpora.
- Evidence correctness on reviewed examples.
- Schema-valid AppSpec generation without fallback on at least 90% of golden
  interview transcripts.
- Exact safety checks for every registered action and failure path.
- Connector fixture tests for pagination, auth failure, rate limiting, partial
  scopes, duplicate delivery, and cursor resume.

### Metrics that decide whether the company is working

- Time from OAuth completion to first useful workspace: target under 15 minutes.
- Interview completion rate.
- Percentage of generated workspaces users keep after seven days.
- Post-generation edit rate and size of edits.
- Weekly users who complete at least one Morphic-surfaced action.
- Accepted judgment rate and false-negative reports.
- Number and value of stalled or missed items recovered.
- Four-week team retention and willingness to pay the proposed price.

Avoid vanity metrics such as number of generated views or number of connectors.

## What exists today versus what is proposed

| Capability | Repository today | Required for the pitched product |
|---|---|---|
| Gmail ingest, triage, safe writes, and demo | Implemented and tested | Keep as proof and secondary connector |
| HubSpot read connector and taxonomy | Implemented foundation | Turn into the primary live demo |
| Vendor manifest and canonical item model | Implemented foundation | Extend with interview/question contracts |
| ViewSpec and trusted renderer | Implemented for the Gmail-shaped app | Generalize into multi-view `AppSpec` shell |
| Action registry | Implemented foundation | Add production preview, idempotency, audit, and HubSpot path |
| Interview to AppSpec loop | Planned and deliberately gated | Core missing product loop |
| Multi-tenant production persistence | Not implemented; local file store today | PostgreSQL tenant model and encrypted credentials |
| Production worker and job lifecycle | Local pipeline exists | Durable background jobs, retries, and status |

This distinction must remain honest in the YC application: Morphic has built
the connector, judgment, safe-action, and bounded-rendering foundations. The
complete interview-generated HubSpot application and multi-tenant production
system are the next milestones, not finished facts.

## Draft YC application answers

Verbatim drafts for the actual application form. Keep them short — partners
skim. Every claim below must stay consistent with the honesty table above.

### Describe what your company does (50 characters)

> AI that turns your CRM into custom team software

(49 characters. Alternates: "An AI forward-deployed engineer for small teams";
"Interviews your team, builds your revenue workspace".)

### What is your company going to make?

> Morphic is an AI forward-deployed engineer. A founder connects HubSpot,
> answers a ten-minute interview about how their team actually sells, and
> Morphic generates a persistent revenue workspace: evidence-backed queues of
> stalled deals, overdue tasks, and contacts awaiting follow-up, with safe
> one-click actions (create task, add note, update deal) and an audit trail.
> The workspace is compiled from the interview into a schema-validated spec —
> not arbitrary generated code — so it stays trustworthy, editable in plain
> English, and connected to live data. The same engine generalizes to any
> operational SaaS (support, commerce, observability) via per-vendor manifests.

### Why did you pick this idea? Do you have domain expertise?

> On the observability team at Interac, product teams came to us because Splunk
> and Dynatrace had their data but not their view. We interviewed each team,
> built custom dashboards, and maintained them as needs changed — a human
> forward-deployed engineering loop. I realized the loop itself could be
> software. Small B2B sales teams have the identical problem with HubSpot:
> the CRM stores the truth but doesn't know how their team operates, and they
> can't afford the RevOps hire who would translate. I've done the manual
> version of this job; Morphic is that job automated.

### Who are your competitors? What do you understand that they don't?

> Today's substitute is manual pipeline review, spreadsheets beside the CRM, or
> a $2-8k/month fractional RevOps consultant. AI app builders (Retool, Lovable)
> assume you know what to build and emit unbounded code. RevOps copilots
> (Clari, Gong, Momentum) ship one fixed workflow to every customer — the same
> one-size-fits-all problem again. What we understand: interface generation is
> now a commodity. The durable asset is the operating interview, the
> eval-backed judgment layer, and the safe-action runtime — the parts of the
> forward-deployed engineer's job that make the output trusted, not just
> rendered.

### How do or will you make money?

> $500 per workspace per month for up to ten users, priced against fractional
> RevOps and missed pipeline, not against software seats. HubSpot has ~250k
> mostly-SMB customers; 1% at this price is ~$15M ARR on the first connector.
> Each additional vendor manifest (Zendesk, Shopify, Splunk) reuses the same
> engine.

### How far along are you?

> The engine foundations are built and tested: vendor connectors (Gmail live
> end-to-end, HubSpot read connector), an eval-gated classification layer with
> evidence and confidence, a canonical data spine, a schema-validated view
> renderer, and a registered safe-action runtime with previews. The remaining
> core loop — interview → compiled HubSpot workspace — is the current milestone,
> [update with interview count and demo status at submission]. Gmail instance
> works as a live demo today.

### How will you get users?

> Founder-led sales to teams already showing the pain: B2B founders running
> pipeline reviews themselves, first sales leads inheriting a messy HubSpot,
> and HubSpot agencies that rebuild the same operating views for every client.
> The opening offer is a free revenue-leak audit on their sandbox or export.
> Conversion event: they ask to keep the workspace connected to live data.

## Focus until the YC application is submitted

1. Freeze broad MVP feature work.
2. Use this narrow HubSpot revenue-operations story consistently throughout
   the application.
3. Complete five manual operating interviews and preserve exact user language.
4. Produce one clickable or recorded golden-path demo using existing foundations
   and mocked interview compilation if necessary, labeled honestly.
5. Show the architecture as evidence that the general platform is intentional,
   while keeping the customer story entirely about the first wedge.
6. Report what is built, what is mocked, and what customer evidence exists
   without blending those categories.

## One-sentence north star

**Morphic gives every small operations team the custom software and operating
judgment of a forward-deployed engineer, starting with revenue teams on
HubSpot.**
