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

async function main(): Promise<void> {
  loadDotEnv();
  const token = process.env.HUBSPOT_TOKEN;
  if (!token) {
    console.error("HUBSPOT_TOKEN missing. Create a HubSpot private app token and add it to .env.");
    process.exitCode = 1;
    return;
  }

  const full = process.argv.includes("--full");
  let cursor: string | undefined;
  if (!full) {
    try {
      cursor = (JSON.parse(readFileSync(OUT, "utf8")) as { cursor?: string }).cursor;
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
    mkdirSync("data", { recursive: true });
    writeFileSync(OUT, JSON.stringify({ pulledAt: new Date().toISOString(), ...batch }, null, 2));
    const counts = new Map<string, number>();
    for (const item of batch.items) counts.set(item.objectType, (counts.get(item.objectType) ?? 0) + 1);
    console.log(`Pulled ${batch.items.length} items in ${Math.round((Date.now() - started) / 100) / 10}s (${cursor ? `since ${cursor}` : "full"}):`);
    for (const [type, n] of counts) console.log(`  ${type}: ${n}`);
    console.log(`Wrote ${OUT}; next cursor ${batch.cursor}`);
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
