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

The engine is the product. The malleable Gmail inbox is instance #1 — proof, not
the point. The moat is persistent, validated, *trusted* apps (evidence +
confidence + safe actions), not one-off view generation a chat agent can fake.

12-month ideal: 5–10 connectors, minutes-to-app, a compounding interview corpus,
per-seat monetization.

The thinking behind this project, shared so the team works from one source of truth.
Produced with gstack (office-hours → CEO → eng → design review).

- [product.md](product.md) — **the product: Morphic, the AI Forward-Deployed
  Engineer** (2026-07-02 pivot). Premises, app-spec, chosen "Hybrid" approach,
  YC RFS positioning + agent-surface decision (2026-07-04), success criteria,
  risks, the Assignment. Start here.
- [fde-engine.md](fde-engine.md) — the FDE engine plan: vendor-agnostic layers
  (now incl. elicitation), tasks E1–E10, HubSpot as connector #2, proof bars.
- [design.md](design.md) — instance #1 (Gmail inbox): problem, wedge, locked
  architecture (T1–T10), design specs, review report. Architecture still live.
- [fde-vendor-api-list.md](fde-vendor-api-list.md) — vendor/API research; the connector roadmap the engine plan draws from.
- [qa-test-plan.md](qa-test-plan.md) — pages, interactions, edge cases, and critical paths to test.

These are living docs. Update them when decisions change; the review report at the
bottom of `design.md` records what was locked and why.
