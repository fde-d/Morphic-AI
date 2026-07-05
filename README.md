# Morphic — the AI Forward-Deployed Engineer

Everyone lives inside vendor SaaS (Gmail, HubSpot, Zendesk, Shopify, Jira…)
whose one-size-fits-all UI never matches how any one person actually works.
Today the fix exists only at the top of the market: a human forward-deployed
engineer sits with the client, asks what they need, and builds custom software
over the vendor's data. It doesn't scale down.

Morphic does that job with an agent: **connect a vendor account → the engine
interviews you like a human FDE would → it assembles your custom app over that
vendor's data and actions, on the spot.** Per-user software, no engineer.

Generated apps are composed from schema-validated app-specs and registered
safe actions declared in a per-vendor manifest — bounded composition, not
arbitrary code-gen. The moat is persistent, validated, *trusted* apps
(evidence + confidence + safe actions), not one-off view generation.

**The engine is the product. The malleable Gmail inbox below is instance #1 —
proof, not the point.**

Planning and design: [docs/planning/](docs/planning/) — start with
[product.md](docs/planning/product.md) (product definition, YC RFS
positioning, the locked plan). Release history: [CHANGELOG.md](CHANGELOG.md).
Deferred work: [TODOS.md](TODOS.md).

## How it works

Connect a vendor account → the engine interviews you like a human FDE → it
assembles a custom app over that vendor's data and actions. One **vendor
manifest** declares the contract (objects, taxonomy, safe actions, auth,
question tree) and feeds every layer, so a new connector is a manifest plus
connector code — the shared engine core is untouched.

```mermaid
flowchart LR
    You([You]) -->|connect account| Connect
    You -->|answer interview| Interview

    subgraph Engine[Shared engine pipeline]
        direction LR
        Connect[Connect<br/>ingest vendor data]
        --> Enrich[Enrich<br/>classify + confidence]
        --> Spine[Spine<br/>typed items, no bodies]
        --> Planner[Planner<br/>view-spec]
        --> Renderer[Renderer<br/>list · board · table]
    end

    subgraph FDE[The FDE loop]
        direction LR
        Interview[FDE Interview<br/>skeleton + agent Qs]
        -->|compile · pure fn| AppSpec[AppSpec<br/>views · actions]
    end

    AppSpec -->|drives the planner| Planner
    Renderer -->|render| App([Your Custom App<br/>judgment views + safe actions])
    App -.->|refine · revise answers → recompile| Interview
```

The **vendor manifest** feeds Connect, Enrich, Planner, and the Interview —
one declarative contract per connector.

## Instance #1: Gmail action triage

AI action triage for Gmail. Surfaces only the emails you owe a reply or action
on, keeps the rest one tap away, and lets an agent reshape the view.

### Status

The full v1 pipeline is built and tested end to end:

```
Gmail ingest  ->  classify (prefilter + Claude)  ->  spine (typed, no bodies)  ->  PWA
                          |                                    |
                          +->  eval harness -> recall gate     +->  notify (push + daily digest)
```

Landed: real Gmail ingest (T1), eval harness (T2), classifier (T3), spine (T4),
PWA action queue (T5), NL malleable views (T6), write actions (T7), notifications
(T8), and per-card trust/confidence (T9). Remaining: Google OAuth verification +
CASA (T10, gates public launch) and growing the eval corpus.

Next up on the engine track: vendor-neutral refactor + HubSpot as connector #2
([docs/planning/fde-engine.md](docs/planning/fde-engine.md)).

### Run

```bash
npm install
npm test          # unit tests (287 across 51 files)
npm run eval:mock # eval the keyless heuristic baseline against the seed corpus
npm run eval:hubspot:mock # eval the HubSpot seed corpus separately
npm run eval:elicit # compile golden interview transcripts into app-specs
npm run eval      # eval the real Claude classifier (needs ANTHROPIC_API_KEY in .env)
```

The eval harness runs the classifier over a frozen labeled corpus
(`eval/corpus.seed.jsonl`) and gates on recall (default ≥95%). This is the loop the
product is built around: change the classifier, run `npm run eval`, read the number.

> The seed corpus is a 10-email placeholder. Replace it with 200+ of your own
> hand-labeled Gmail emails (see "The Assignment" in the design doc) before the
> recall number means anything.

### Layout

| Path | What |
|------|------|
| `src/spine/` | Typed data model — metadata + classification + evidence, **no email bodies** |
| `src/ingest/` | `Ingest` interface (poll now, push later) + in-memory mock |
| `src/classify/` | Include-only prefilter + Claude classifier (+ deterministic mock) |
| `src/eval/` | Corpus loader, recall/precision metrics, `npm run eval` CLI |
| `src/viewspec/` | NL instruction → JSON view-spec (Claude + keyless mock) |
| `src/appspec/` | Versioned generated-app spec + validation and overlay replay |
| `src/elicit/` | FDE interview sessions, compile path, persistence, and goldens |
| `src/actions/` | Write actions — archive/done/snooze with Gmail write-back |
| `src/connectors/` | Vendor connectors and read/write adapters |
| `src/notify/` | Push + daily digest for action emails (Web Push behind a `Notifier` port) |
| `src/ui/` | Web-first React UI (shadcn/ui + Tailwind) — action queue, "Everything else", NL view bar |
| `src/components/ui/` | shadcn/ui primitives — compose these, don't hand-roll new components |
| `src/server/` | Local API the PWA reads (`npm run server`) |
| `eval/` | Frozen labeled corpus |

### Key invariants

- **No email bodies are persisted.** Bodies are read transiently for classification
  and dropped; only metadata + a short evidence snippet survive into the spine.
- **The prefilter never excludes.** It can only auto-include obvious action emails
  or pass to the LLM — never drop a message, which would be a silent miss.
- **Recall over precision.** A false positive is a glance; a false negative is the
  missed email that costs you.

### Notifications (T8)

Two channels, both body-free:

- **Instant push** — only *high*-confidence action emails buzz (borderline items
  stay quiet; a wrong buzz erodes trust fastest). Sent right after each sync,
  once per email.
- **Daily digest** — every open action item, soonest deadline first, at
  `DIGEST_HOUR` (default 8am), or on demand via `POST /api/digest`.

Setup: `npx web-push generate-vapid-keys`, put the pair in `.env`, restart the
server, then tap the bell in the app's top bar. Without keys the server logs
notifications through a mock instead of pushing.

## Next

- Engine: replace the stub HubSpot interview tree with content from the five
  manual FDE interview sessions, then run the E7 connector retro to decide the
  next connector ([docs/planning/product.md](docs/planning/product.md), "The
  Assignment").
- Gmail track: T10 Google OAuth verification + CASA (write scope) — gates
  public launch; grow the eval corpus from the 10-email seed to 200+
  hand-labeled emails.
