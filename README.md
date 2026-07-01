# gmail-triage

AI action triage for Gmail. Surfaces only the emails you owe a reply or action on,
keeps the rest one tap away, and lets an agent reshape the view. Students are the
launch beachhead; the tool is generic to any Gmail user.

Full plan: [docs/gstack/design.md](docs/gstack/design.md).

## Status

Foundation slice (the classifier core — built first because it's the whole game):

```
ingest (interface + mock)  ->  classify (prefilter + Claude)  ->  spine (typed, no bodies)
                                        |
                                        +->  eval harness  ->  recall gate
```

Built and tested. Real Gmail ingest (T1) and the PWA action queue (T5) come next.

## Run

```bash
npm install
npm test          # unit tests (15)
npm run eval:mock # eval the keyless heuristic baseline against the seed corpus
npm run eval      # eval the real Claude classifier (needs ANTHROPIC_API_KEY in .env)
```

The eval harness runs the classifier over a frozen labeled corpus
(`eval/corpus.seed.jsonl`) and gates on recall (default ≥95%). This is the loop the
product is built around: change the classifier, run `npm run eval`, read the number.

> The seed corpus is a 10-email placeholder. Replace it with 200+ of your own
> hand-labeled Gmail emails (see "The Assignment" in the design doc) before the
> recall number means anything.

## Layout

| Path | What |
|------|------|
| `src/spine/` | Typed data model — metadata + classification + evidence, **no email bodies** |
| `src/ingest/` | `Ingest` interface (poll now, push later) + in-memory mock |
| `src/classify/` | Include-only prefilter + Claude classifier (+ deterministic mock) |
| `src/eval/` | Corpus loader, recall/precision metrics, `npm run eval` CLI |
| `eval/` | Frozen labeled corpus |
| `docs/gstack/` | Plan, architecture, QA test plan |

## Key invariants

- **No email bodies are persisted.** Bodies are read transiently for classification
  and dropped; only metadata + a short evidence snippet survive into the spine.
- **The prefilter never excludes.** It can only auto-include obvious action emails
  or pass to the LLM — never drop a message, which would be a silent miss.
- **Recall over precision.** A false positive is a glance; a false negative is the
  missed email that costs you.

## Next

- T1: real Gmail ingest (OAuth + poller behind the `Ingest` interface) — needs a
  Google Cloud OAuth client. See `.env.example`.
- T5: the PWA action queue + "Everything else" + the malleable NL view bar.
