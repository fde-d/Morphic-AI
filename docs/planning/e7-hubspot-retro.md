# E7 HubSpot Connector Retro

Status: E7 complete as a decision artifact, not a connector #3 implementation.

## Evidence Used

- Local commit history for HubSpot paths:
  - `a3201454` at 2026-07-04 10:44:12 -0400: E1 HubSpot read-only connector + findings doc.
  - `b6088963` at 2026-07-04 14:00:46 -0400: E1 coverage tests for backoff, client edge paths, and map fallbacks.
  - `3b3672d5` at 2026-07-04 17:27:32 -0400: E-M vendor manifest contract.
  - `4794f43a` / `96468b3d` on 2026-07-05: E4 action registry + HubSpot write-path hardening.
- `spike-e1-hubspot.md`: live HubSpot pull verified on 2026-07-04, including full pull, incremental pull, mapping, and association findings.
- `fde-engine.md`: E2/E3/E5 landed on 2026-07-04, E4 on 2026-07-05, E6 on 2026-07-08.

The clock below is intentionally conservative: it separates "elapsed calendar" from repeatable connector-author work, because HubSpot also forced engine contract work that connector #3 should not repeat.

## Time Split

| Bucket | Evidence | Repeatable for connector #3? | Estimate |
| --- | --- | --- | --- |
| Tier 0 read connector | HubSpot E1 commits from 10:44 to 14:00 on 2026-07-04, live verification at 12:45 | Yes | 0.5 day with docs/scaffold |
| Connector tests | E1 coverage commit at 14:00 plus current `src/connectors/hubspot/*.test.ts` pattern | Yes | 0.5 day |
| Manifest binding | E-M captured HubSpot properties, last-modified fields, and associations later on 2026-07-04 | Mostly yes, now documented | 0.25-0.5 day |
| Tier 1 rules + corpus | E6 HubSpot taxonomy/corpus/eval completed on 2026-07-08 | Yes, but domain-label work | 0.5-1 day |
| Safe-write executors | E4 action registry and HubSpot write client on 2026-07-05 | Optional for read-only connector #3 | 0.5-1 day if needed |
| Engine contract forced by HubSpot | neutral `Item`, manifest schema, taxonomy config, field catalog, eval plumbing, CI guardrails | No | sunk cost |

Connector #3 target: Tier 0 + conservative Tier 1 in 2-3 focused days, with no engine-core edits. The original <=2-week target still stands because OAuth edge cases, sandbox data setup, and a real user workflow can consume the slack.

## What HubSpot Forced Once

- Neutral `Item` instead of email-shaped `RawMessage`.
- `parties[]` instead of one `from`.
- Vendor `status` kept separate from model/rule classification.
- Per-object `lastModifiedProp`.
- Association hydration as manifest data.
- Manifest/code seam checks (`M310`/`M311`/`M312`).
- Per-vendor keyless eval gates.

Connector #3 should reuse these, not rediscover them.

## Connector #3 Decision

Choose **Zendesk** for the clean-room connector #3 test.

Why Zendesk:

- Similar enough to HubSpot to test the manifest contract honestly: tickets, users, organizations, comments, macros, status, priority, assignee.
- Different enough to catch overfitting: support queues are not CRM deals/tasks, and the primary judgment labels will be response/risk/SLA-shaped.
- Clear user workflow: "what tickets need my attention now?" is close to the v0 promise and easier to validate with five-session interview output.
- Lower write-risk than Shopify for the next proof. Shopify introduces money, fulfillment, inventory, refunds, and payment-adjacent actions too early.

Do **not** start Zendesk before E8. The MVP path is still: five manual FDE sessions -> `npm run interview:check` passes -> E8 skeleton -> read-only HubSpot app generated from the interview. Zendesk is the next proof after the interview/app loop is real.

## Go / No-Go Rules

Go for Zendesk connector #3 when:

- E8 compiles a valid app-spec from the five manual sessions.
- The Zendesk PR can carry `connector:zendesk`.
- The diff stays inside `src/connectors/zendesk/` and `src/manifest/examples/zendesk.manifest.json`.
- Tier 0 + Tier 1 lands without changing spine, planner, renderer, Gmail, or HubSpot paths.

No-go / stop-and-deepen if:

- Zendesk requires a new core concept not expressible as object fields, associations, taxonomy rules, field catalog, or safe actions.
- The connector needs more than two weeks after the guide/scaffold.
- The five E8 sessions point harder at HubSpot/Gmail depth than breadth.

## Next Concrete Work

1. Capture five manual FDE interview sessions.
2. Run `npm run interview:check` until it passes.
3. Build E8 skeleton from those sessions.
4. Only then open a clean-room `connector:zendesk` PR.
