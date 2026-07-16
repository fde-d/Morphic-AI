# Morphic — connector-neutral AI workspaces

Morphic turns an operating goal plus a capability contract into a persistent,
trusted workspace. The MVP is connector-agnostic: it runs with credential-free
fixtures by default, and every real app connection is authorized and accessed
through Composio. Morphic does not maintain direct vendor authentication paths.

The user chooses a connected source, states what the workspace should help them
decide, and selects a focus and layout. Morphic compiles that intent into a
schema-validated `AppSpec`, renders evidence-backed work, previews registered
safe actions before confirmation, and records every confirmed mock write in an
audit trail.

## Run the MVP

```bash
npm install
npm run demo
```

Open <http://127.0.0.1:5173>. The command starts the neutral API and web app
together. No API keys or vendor credentials are required.

```bash
npm run typecheck
npm run test
npm run build
npm run mvp:demo-check
npm run mvp:validated-check
```

Both readiness checks measure the credential-free connector-neutral runtime.
Optional Composio-managed connector failures do not weaken that proof bar.

## Add apps through Composio

Open **Connectors** in the app. The two sample sources remain available without
credentials. Every real source—including Notion, Linear, Gmail, and HubSpot—is
added through Composio. Managed connections are read-only in this phase, and
credentials never appear in bootstrap or status responses.

To enable managed connectors:

1. Create a Composio project key at <https://dashboard.composio.dev>.
2. Set `COMPOSIO_API_KEY` in `.env`. Keep
   `MORPHIC_COMPOSIO_USER_ID` stable so the correct user's connections are
   reused after reconnecting.
3. Restart Morphic, choose an app, and complete the Composio-hosted sign-in
   page. No vendor token is entered into Morphic.

Each real connection gets a narrowly scoped Composio Session with only its
allowlisted read tools, sandboxing disabled, and a private hosted MCP endpoint.
Morphic uses the server-side Session SDK for deterministic sync and keeps the
MCP URL and headers private so approval, normalization, and audit boundaries
remain under Morphic's control.

- Composio retains the external account authorization. Morphic stores only the
  current in-memory session and opaque account reference; removing a source from
  Morphic does not silently revoke the upstream app account.

Planning and architecture: [docs/planning/mvp-architecture.md](docs/planning/mvp-architecture.md).
Release history: [CHANGELOG.md](CHANGELOG.md). Deferred work: [TODOS.md](TODOS.md).

## How the MVP works

One capability manifest declares objects, fields, taxonomy, and registered safe
actions. The shared core consumes only this contract; fixture-specific code
stays behind the connector adapter.

```mermaid
flowchart LR
    You([You]) -->|choose connected source| Connect
    You -->|goal + focus + layout| Intent

    subgraph Engine[Shared engine pipeline]
        direction LR
        Connect[Connector adapter<br/>neutral records]
        --> Enrich[Judgment<br/>evidence + confidence]
        --> Spine[Spine<br/>typed items, no bodies]
        --> Planner[Planner<br/>view-spec]
        --> Renderer[Renderer<br/>list · board · table]
    end

    subgraph FDE[The FDE loop]
        direction LR
        Intent[Structured intent]
        -->|deterministic compile| AppSpec[AppSpec v1<br/>views · actions]
    end

    AppSpec -->|drives the planner| Planner
    Renderer -->|render| App([Your Custom App<br/>judgment views + safe actions])
    App -.->|refine intent → recompile| Intent
```

The proof bar still uses two credential-free fixtures with different object
shapes and actions. Optional Composio-managed sources pass through the same
compiler, runtime, API, and UI without becoming primary dependencies.

## Regression evidence

```bash
npm test # run the complete unit and integration suite
npm run eval:mock # eval the keyless heuristic baseline against the seed corpus
npm run eval:hubspot:mock # eval HubSpot manifest rules against the seed corpus
npm run eval:elicit # compile golden interview transcripts into AppSpecs
npm run corpus:check # validate the current Gmail seed corpus
npm run corpus:ready # fails until the Gmail corpus reaches the 200+ target
npm run demo:seed # write sample action-queue data to data/spine.json if empty
npm run interview:check # validate the five post-MVP FDE session records
npm run eval      # eval the real Claude classifier (needs ANTHROPIC_API_KEY in .env)
```

The eval harness runs the classifier over frozen labeled corpora and gates on
recall. Gmail and HubSpot datasets remain domain regression evidence; they do
not provide live connection paths or determine connector-neutral MVP readiness.

> The seed corpus is a 10-email placeholder. Replace it with 200+ of your own
> hand-labeled Gmail emails (see "The Assignment" in the design doc) before the
> recall number means anything.

### Layout

| Path | What |
|------|------|
| `src/spine/` | Typed data model — metadata + classification + evidence, **no email bodies** |
| `src/classify/` | Include-only prefilter + Claude classifier (+ deterministic mock) |
| `src/eval/` | Corpus loader, recall/precision metrics, `npm run eval` CLI |
| `src/viewspec/` | NL instruction → JSON view-spec (Claude + keyless mock) |
| `src/appspec/` | Versioned generated-app spec + validation and overlay replay |
| `src/elicit/` | FDE interview sessions, compile path, persistence, and goldens |
| `src/actions/` | Safe-action registry and test executors |
| `src/mvp/` | Connector-neutral runtime, fixture adapters, AppSpec compiler, and allowlisted Composio recipes |
| `src/connectors/` | Offline vendor-shaped mapping, manifest, and regression helpers; no authentication clients |
| `src/notify/` | Push + daily digest for action emails (Web Push behind a `Notifier` port) |
| `src/ui/` | Web-first React UI (shadcn/ui + Tailwind) — connector catalog, generated workspace, safe actions, and audit history |
| `src/components/ui/` | shadcn/ui primitives — compose these, don't hand-roll new components |
| `src/server/` | Local API the PWA reads (`npm run server`) |
| `eval/` | Frozen labeled corpus |

### Key invariants

- **No raw source bodies are persisted in the spine.** Managed connector output
  is normalized to bounded metadata and short evidence before local storage.
- **The prefilter never excludes.** It can only auto-include obvious action emails
  or pass to the LLM — never drop a message, which would be a silent miss.
- **Recall over precision.** A false positive is a glance; a false negative is the
  missed email that costs you.

### Notification regression seam (not in the current connector MVP)

The body-free push and digest modules remain as offline regression coverage.
They are not fed by Composio connector syncs in the current MVP and do not add
another connection or authentication path.

- **Instant push** — only *high*-confidence fixture items are eligible; the
  module deduplicates notifications per item.
- **Daily digest** — every open action item, soonest deadline first, at
  `DIGEST_HOUR` (default 8am), or on demand via `POST /api/digest`.

Setup: `npx web-push generate-vapid-keys`, put the pair in `.env`, restart the
server, then tap the bell in the app's top bar. Without keys the server logs
notifications through a mock instead of pushing.

### Local Data Wipe

Preview the local deletion path with `npm run data:wipe:dry-run`, then remove
gitignored app state with `npm run data:wipe -- --yes`. This deletes local
spine, notification, and API-token artifacts under `data/`; it does not edit
`.env` or revoke an account retained by Composio. Remove the source in Morphic,
then revoke or delete the connected account in Composio when testing deletion.

Static launch-policy pages live at `/privacy.html` and `/data-deletion.html`
when the app is deployed.

## Next

- Run the five manual FDE interview sessions as post-MVP validation
  ([docs/planning/product.md](docs/planning/product.md), "The Assignment"),
  then refine the seeded elicitation and AppSpec workspace from those findings.
- Expand tested Composio normalization recipes only after each app passes the
  same connector-contract, privacy, and read-boundary checks.
