# Connector Authoring Guide v1

This is the clean-room path for connector #3. The target is not "write a
one-off integration"; it is "prove a new vendor can ship through the manifest
contract without touching the engine core."

Reference files:

- `src/manifest/schema.ts` is the source of truth for the contract.
- `docs/planning/manifest-schema-reference.md` is generated from that schema.
- `src/manifest/examples/gmail.manifest.json` is the full Tier 3 reference.
- `src/manifest/examples/hubspot.manifest.json` is the current Tier 1 connector
  #2 reference.

## Proof Bar

A read-only connector should land with:

- Manifest only for vendor contract: auth, limits, object types, fields,
  associations.
- Connector code only under `src/connectors/<vendor>/`.
- A PR label `connector:<vendor>`; CI will reject changes outside
  `src/connectors/<vendor>/` and `src/manifest/examples/<vendor>.manifest.json`.
- A code binding that catches manifest/property drift in `npm run
  manifest:check`.
- A small frozen corpus and keyless eval when the connector reaches Tier 1.
- No edits to spine, planner, renderer, or Gmail behavior unless the change is a
  measured engine gap.

Track time in two buckets:

- Engine work forced by vendor #2 or #3.
- Repeatable connector work a third-party author would do from this guide.

Connector #3 is the real speed test. HubSpot taught the contract; Zendesk or
Shopify should prove the contract.

## Build Order

1. Pick the initial object set.

   Start with the workflow's decision objects, not every API surface. HubSpot
   started with contacts, companies, deals, tasks, and tickets because those
   cover sales/support action triage.

2. Declare the Tier 0 manifest.

   Fill `auth`, `limits`, `objectTypes`, `fields`, `lastModifiedProp`, and any
   `associations`. Keep `$comment` notes in the JSON; the loader strips them
   before validation.

3. Add the connector seam.

   Create `src/connectors/<vendor>/types.ts`, the read client, mapper, and
   `manifest-binding.ts`. The binding should compare the manifest's fields and
   `lastModifiedProp` values against the connector's requested properties.

4. Validate before adding behavior.

   Run `npm run manifest:check`. Do not build UI or classifier work until the
   manifest and code binding agree.

5. Add Tier 1 judgment only when there is a real rule.

   Prefer conservative rules-before-LLM for status/date cases. HubSpot's first
   useful labels are `overdue_task`, `stalled_deal`, and `unanswered_ticket`;
   Gmail has no vendor status and therefore keeps rules empty.

6. Freeze a tiny corpus.

   Add JSONL examples that include neutral `Item` rows plus the expected label.
   Wire an eval script before increasing the taxonomy's ambition.

7. Add Tier 2/Tier 3 only when the first app needs them.

   Field catalog and actions are capability bumps. A connector can be valuable
   at Tier 0 or Tier 1 if it gives the interview/app shell real records and
   judgment labels.

## HubSpot Lessons To Reuse

- Request explicit fields. Many CRMs return thin objects unless every property
  is named.
- `lastModifiedProp` can differ by object type, so declare it per object.
- Rate limits are product behavior. Put retryable statuses and budget in the
  manifest.
- Associations are not optional polish. They often fill the `party` slot users
  actually recognize.
- Private-app tokens are acceptable for local proof; OAuth is the launch path.
- Rules must be boring before they are clever. Date/status rules are measurable
  and keyless.

## Commands

```bash
npm run manifest:schema-doc:check
npm run manifest:check
npm run connector:guard -- --labels connector:zendesk --files src/connectors/zendesk/client.ts,src/manifest/examples/zendesk.manifest.json
npm run test
npm run eval:hubspot:mock
```

Use the HubSpot eval command as a pattern; connector #3 should get its own
vendor eval once it has Tier 1 labels.
