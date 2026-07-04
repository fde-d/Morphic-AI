import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadDotEnv } from "../../env.js";
import { HubSpotClient } from "./client.js";
import { HubSpotIngest } from "./ingest.js";
import { HubSpotAuthError } from "./errors.js";

// CLI: one HubSpot pull → data/hubspot-pull.json. Mirrors gmail:poll
// (src/ingest/gmail/poll-once.ts). Resumable: reuses the cursor from the
// previous pull file unless --full is passed.
//
// Setup: create a HubSpot private app (Settings → Integrations → Private
// Apps) with crm.objects.{contacts,companies,deals,tickets}.read scopes,
// then put HUBSPOT_TOKEN=pat-... in .env. Optional: HUBSPOT_PORTAL_ID for
// deep links.

const OUT = "data/hubspot-pull.json";

interface StoredPull {
  cursor?: string;
  items?: Array<{ id: string }>;
}

async function main(): Promise<void> {
  loadDotEnv();
  const token = process.env.HUBSPOT_TOKEN;
  if (!token) {
    console.error("HUBSPOT_TOKEN missing. Create a HubSpot private app token and add it to .env.");
    process.exitCode = 1;
    return;
  }

  // Incremental pulls return only the delta, so the file is a store, not a
  // snapshot: merge new items over previous ones by id (spike-scale stand-in
  // for the spine store's dedupe; see spike doc finding 8).
  const full = process.argv.includes("--full");
  let cursor: string | undefined;
  let previous: StoredPull["items"] = [];
  if (!full) {
    try {
      const stored = JSON.parse(readFileSync(OUT, "utf8")) as StoredPull;
      cursor = stored.cursor;
      previous = stored.items ?? [];
    } catch {
      // No previous pull — full pull.
    }
  }

  const ingest = new HubSpotIngest(new HubSpotClient(token), {
    portalId: process.env.HUBSPOT_PORTAL_ID,
  });

  try {
    const started = Date.now();
    const batch = await ingest.pull(cursor);
    const merged = new Map((previous ?? []).map((item) => [item.id, item]));
    for (const item of batch.items) merged.set(item.id, item);
    const items = [...merged.values()];
    mkdirSync("data", { recursive: true });
    writeFileSync(OUT, JSON.stringify({ pulledAt: new Date().toISOString(), cursor: batch.cursor, items }, null, 2));
    const counts = new Map<string, number>();
    for (const item of batch.items) counts.set(item.objectType, (counts.get(item.objectType) ?? 0) + 1);
    console.log(`Pulled ${batch.items.length} items in ${Math.round((Date.now() - started) / 100) / 10}s (${cursor ? `since ${cursor}` : "full"}):`);
    for (const [type, n] of counts) console.log(`  ${type}: ${n}`);
    console.log(`Wrote ${OUT} (${items.length} total); next cursor ${batch.cursor}`);
  } catch (err) {
    if (err instanceof HubSpotAuthError) {
      console.error(`${err.message} — check the token's scopes include crm.objects.*.read.`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

void main();
