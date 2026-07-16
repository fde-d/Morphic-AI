# Planning

## Vision

**Morphic is the AI Forward-Deployed Engineer.** Everyone lives inside vendor
SaaS (HubSpot, Zendesk, Shopify, Gmail, Jira…) whose one-size-fits-all UI never
matches how any one person actually works. Today the fix exists only at the top
of the market: a human FDE sits with the client, asks what they need, and builds
custom software over the vendor's data. It doesn't scale down.

Morphic does that job with an agent: **connect a vendor account → the engine
interviews you like a human FDE would → it assembles your custom app over that
vendor's data and actions, on the spot.** Per-user software, no engineer.

The engine is the product. The MVP core is connector-agnostic, and every real
app connection is authorized and accessed through Composio. Morphic does not
ship direct vendor authentication paths. The moat is persistent, validated,
*trusted* apps (evidence +
confidence + safe actions), not one-off view generation a chat agent can fake.

12-month ideal: 5–10 connectors, minutes-to-app, a compounding interview corpus,
per-seat monetization.

The thinking behind this project, shared so the team works from one source of truth.
The 2026-07-02 plan was produced with gstack (office-hours → CEO → eng →
design review); those reports are retained in product.md as the locked record.
From 2026-07-06 the plan is maintained directly.

**Where we are (updated 2026-07-16):** the engine refactor, seeded elicitation
scaffold, AppSpec evaluation, and background-sync infrastructure remain shipped
v0.2 capabilities. A0 manual FDE sessions remain post-MVP validation. The
current MVP proof is connector-neutral, and Composio is the only supported
authentication and transport boundary for real apps.

- [mvp-architecture.md](mvp-architecture.md) — **current MVP architecture source
  of truth** (founder decisions beginning 2026-07-13): connector-neutral core,
  fixture/import demo path, proof bar, deferrals, and open decisions. Start here
  for MVP scope and sequencing.
- [product.md](product.md) — **the product: Morphic, the AI Forward-Deployed
  Engineer** (2026-07-02 pivot; long-term thesis). Premises, app-spec, chosen "Hybrid" approach,
  YC RFS positioning + agent-surface decision (2026-07-04), success criteria,
  risks, the Assignment. Start here.
- [fde-engine.md](fde-engine.md) — FDE engine implementation history and backlog,
  including the shipped v0.2 elicitation and background-sync scaffolds plus the
  current connector-neutral override.
- [a0-fde-sessions.md](a0-fde-sessions.md) — post-MVP validation doc: five
  manual FDE sessions, 10-question script, app-sketch and demand-signal capture
  templates.
- [fde-interview-kit.md](fde-interview-kit.md) — the E8 gate artifact: 10-question
  manual FDE script, five-session evidence checklist, capture template, and
  draft question tree.
- [connector-authoring-guide.md](connector-authoring-guide.md) — historical E7
  direct-connector guide. New live apps use tested Composio recipes instead.
- [e7-hubspot-retro.md](e7-hubspot-retro.md) — historical direct-connector
  implementation evidence and time split.
- [e8-pre-a2ui-verdict.md](e8-pre-a2ui-verdict.md) — rendering-standard verdict:
  local AppSpec shell now, A2UI/AG-UI-shaped adapter later.
- [manifest-schema-reference.md](manifest-schema-reference.md) — generated
  connector manifest schema reference; refresh with `npm run
  manifest:schema-doc`.
- [design.md](design.md) — Gmail reference application: problem, earlier wedge,
  architecture (T1–T10), design specs, and review report. It is not the current
  MVP plan.
- [fde-vendor-api-list.md](fde-vendor-api-list.md) — vendor/API research; the connector roadmap the engine plan draws from.
- [qa-test-plan.md](qa-test-plan.md) — pages, interactions, edge cases, and critical paths to test.

These are living docs. Update them when decisions change; the review report at the
bottom of `design.md` records what was locked and why.
