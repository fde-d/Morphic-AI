# Spike E1 — HubSpot read-only connector (findings)

Status: code landed on `spike/e1-hubspot-connector` (client + ingest + map +
dashboard, 16 tests). Real-data pull pending a HubSpot private-app token
(`HUBSPOT_TOKEN` in `.env`, then `npm run hubspot:pull && npm run
hubspot:dashboard`). Everything below is forced by the API shape and the code,
not by data volume, so the abstractions list stands; re-check the two flagged
items after the first real pull.

## What was built

- `src/connectors/hubspot/` — port (`HubSpotApi`) + fetch client (private-app
  Bearer token), pulls contacts / companies / deals / tasks / tickets via CRM
  v3, paged; incremental pulls via the search API on last-modified.
- `HubSpotIngest.pull(cursor?)` — second `Ingest`-style port. Deliberately NOT
  `src/ingest/types.ts#Ingest` (see spine verdict).
- `map.ts` → `ConnectorItem`: the draft of E2's vendor-neutral `Item`.
- `npm run hubspot:pull` → `data/hubspot-pull.json`; `npm run
  hubspot:dashboard` → static `data/hubspot-dashboard.html` (throwaway,
  per spike charter).

## Abstractions vendor #2 actually forces

1. **The ingest payload is vendor-shaped, not message-shaped.** Gmail's
   `RawMessage` (meta + transient body + threadContext) has no HubSpot
   equivalent. What generalizes is `pull(cursor?) → { items, cursor }` with a
   vendor-typed item. E2's `Item` needs exactly what `ConnectorItem` has:
   `id, vendorId, objectType, title, parties[], createdAt, updatedAt,
   dueDate?, status?, sourceRef, payload`.
2. **Parties is a list, not a `from`.** One sender per email; 0..n
   contacts/owners per CRM object. `EmailMeta.from` must become
   `parties: Array<{name, email?, role?}>`.
3. **Vendor-truth status vs model-derived class.** `dealstage` /
   `hs_task_status` / ticket stage are authoritative vendor state with no Gmail
   analog. The spine must carry BOTH `status` (vendor truth) and the
   classification (model opinion). HubSpot's taxonomy (stalled_deal /
   overdue_task / unanswered_ticket) is largely *computable from status +
   dates* — the enrichment layer needs a rules-before-LLM slot, not just a
   prompt template. This narrows E3.
4. **Cursor semantics differ per vendor and must stay opaque.** Gmail:
   historyId with gap-404 → full resync. HubSpot: no history log; incremental =
   search on last-modified (property name differs per object type:
   `lastmodifieddate` on contacts, `hs_lastmodifieddate` elsewhere), and
   **deletes/archives are invisible to incremental pulls** — the engine needs a
   periodic full-pull reconcile hook as a first-class concept, not a Gmail
   afterthought.
5. **Retry/backoff is engine code.** `connectors/hubspot/backoff.ts` is the
   Gmail one parameterized on an `isRetryable` predicate. Extract in E2; both
   vendors keep only their error mapping (401/403 → AuthError, 429/5xx →
   RateLimitError, `retry-after` honored).
6. **Properties-to-request is manifest data.** CRM v3 returns nothing useful
   unless you name properties per object type. `PROPERTIES` in `types.ts` is
   the first concrete field-catalog entry for E-M / E5.
7. **Multi-entity fetch loop.** Gmail pulls one entity (messages); HubSpot
   pulls five with identical paging. The engine loop is
   `for objectType × pages`, with per-type properties + last-modified prop —
   another manifest-driven piece.

Flagged for the real pull: (a) associations (deal ↔ contact) — parties for
deals/tickets arrive empty until we pull associations; that's an extra API
call per type and may deserve engine support; (b) rate-limit behavior at
volume (190 req/10s private-app budget vs 5 types × pages).

## Build-vs-adopt: MCP servers / unified-API vendors (Composio, Nango, Merge)

**Verdict: build the connector layer; do not adopt for the read path.**
Adopt-later remains open for long-tail vendors post-E7.

- **Merge** (unified API): normalizes into *their* category models (CRM, HRIS,
  ticketing). Our thesis IS the normalization layer — `Item`, taxonomy,
  field catalog are the product (fde-engine.md locked decisions). Renting the
  normalization outsources the differentiator and caps the field catalog at
  Merge's common model. No.
- **Nango** (integration infra): solves OAuth + sync scheduling + webhooks,
  leaves the model to us. Most attractive of the three, but the spike shows
  our sync core is ~200 lines per vendor once backoff/paging are engine-level;
  the hard 20% (cursor semantics, delete reconcile, per-type properties) stays
  ours *anyway*. Adds a hosted dependency + per-connection pricing against a
  self-serve consumer-ish price point. Revisit at connector #4+ if OAuth
  maintenance dominates E7's time-to-connector number.
- **Composio / MCP servers**: agent-tool-call oriented (act on demand), not
  bulk-sync oriented (pull → classify → render). Wrong shape for the spine's
  ingest path. MCP *is* interesting later for the action layer (E4) where
  "call one tool with params" matches MCP semantics — note for E4, not E1.
- Pricing for all three not re-verified this week (knowledge, not fresh
  quotes); doesn't change the architecture verdict, does affect any
  adopt-later call at E7.

## Reuse-vs-rebuild: the email-shaped spine

**Verdict: strangler-rebuild (as E2 planned), and the spike says the seam
holds.** HubSpot data does NOT fight the *architecture* (poll behind a port →
typed store → classify → view-spec); it fights the *email nouns*. Specifically:

- Reusable as-is: port pattern, backoff, store dedupe-by-id, confidence bands,
  view-spec apply pipeline.
- Rebuild in E2: `EmailMeta` → neutral `Item` (per abstraction #1/#2),
  `ClassifiedEmail` → `Item + Classification`, spine store keyed on
  `vendorId:objectType:id` (already the `ConnectorItem.id` format).
- New engine concepts the Gmail app never needed: vendor `status` field,
  rules-before-LLM enrichment slot, full-pull reconcile hook.

## Next

1. User: create HubSpot dev account + private app token → `npm run
   hubspot:pull` on real data → close out the two flagged items (associations,
   rate limits).
2. E-M (manifest zod schema) can start now — `PROPERTIES`,
   `LAST_MODIFIED_PROP`, and the taxonomy draft are its first three fields.
3. E2 spec is effectively written by `ConnectorItem` — promote it out of the
   connector into `src/spine/` and strangle `EmailMeta` onto it, Gmail eval
   gate green throughout.
