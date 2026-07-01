import { loadDotEnv } from "../env.js";
import { buildDeps } from "./deps.js";
import { syncOnce } from "./sync.js";
import { GmailAuthError } from "../ingest/gmail/errors.js";

// One-shot sync: pull new Gmail, classify, write data/spine.json. Run this to
// populate the store, then `npm run server` to serve it to the app. Set
// CLASSIFIER=mock to skip the LLM. Run: `npm run sync`.
async function main() {
  loadDotEnv();
  const deps = buildDeps();
  console.log("Syncing… (Gmail → classifier → spine)");
  const result = await syncOnce(deps);
  console.log(`✓ fetched ${result.fetched}, newly added ${result.added}, total in store ${deps.store.all().length}`);
}

main().catch((err) => {
  if (err instanceof GmailAuthError) {
    console.error("\n✗ Gmail auth expired. Re-run `npm run gmail:auth`.");
  } else {
    console.error("\n✗ Sync failed:", err instanceof Error ? err.message : err);
  }
  process.exit(1);
});
