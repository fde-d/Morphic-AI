import { loadDotEnv } from "../../env.js";
import { createGmailApi } from "./auth.js";
import { GmailIngest } from "./gmail-ingest.js";

// Smoke test the real Gmail ingest end to end: OAuth → poll → mapped messages.
// Run: `npm run gmail:poll [cursor]`. Pass the printed cursor back on a second
// run to see incremental sync (only what changed since).
async function main() {
  loadDotEnv();
  const cursor = process.argv[2];
  const ingest = new GmailIngest(createGmailApi());

  const batch = await ingest.poll(cursor);
  console.log(`\nFetched ${batch.messages.length} message(s). Next cursor: ${batch.cursor}\n`);
  for (const m of batch.messages.slice(0, 15)) {
    console.log(`- [${m.meta.from.name}] ${m.meta.subject}`);
  }
  if (batch.messages.length === 0) console.log("(inbox empty, or nothing new since the cursor)");
  console.log("");
}

main().catch((err) => {
  console.error("\n✗ Poll failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
