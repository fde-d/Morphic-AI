import { readFileSync, writeFileSync } from "node:fs";
import type { ConnectorItem } from "./types.js";

// CLI: data/hubspot-pull.json → data/hubspot-dashboard.html. Throwaway spike
// artifact (E1: "render a basic dashboard", timeboxed) — a generated static
// report under gitignored data/, NOT app UI, so it does not use the shadcn
// component system. The real HubSpot views arrive with E5 (planner field
// catalog) inside the app shell.

const IN = "data/hubspot-pull.json";
const OUT = "data/hubspot-dashboard.html";

interface PullFile {
  pulledAt: string;
  cursor: string;
  items: ConnectorItem[];
}

function main(): void {
  let pull: PullFile;
  try {
    pull = JSON.parse(readFileSync(IN, "utf8")) as PullFile;
  } catch {
    console.error(`${IN} missing or unreadable — run \`npm run hubspot:pull\` first.`);
    process.exitCode = 1;
    return;
  }

  const byType = new Map<string, ConnectorItem[]>();
  for (const item of pull.items) {
    const list = byType.get(item.objectType) ?? [];
    list.push(item);
    byType.set(item.objectType, list);
  }

  const now = Date.now();
  const deals = byType.get("deals") ?? [];
  const dealsByStage = new Map<string, ConnectorItem[]>();
  for (const d of deals) {
    const stage = d.status ?? "(no stage)";
    const list = dealsByStage.get(stage) ?? [];
    list.push(d);
    dealsByStage.set(stage, list);
  }
  const overdueTasks = (byType.get("tasks") ?? []).filter(
    (t) => t.status !== "COMPLETED" && t.dueDate && Date.parse(t.dueDate) < now,
  );
  const openTickets = (byType.get("tickets") ?? []).filter((t) => t.status !== "4"); // stage 4 = closed in the default pipeline

  const counts = [...byType.entries()]
    .map(([type, items]) => `<div class="stat"><div class="n">${items.length}</div><div>${esc(type)}</div></div>`)
    .join("");

  const stageRows = [...dealsByStage.entries()]
    .map(([stage, list]) => {
      const amount = list.reduce((sum, d) => sum + (Number(d.payload.amount) || 0), 0);
      return `<tr><td>${esc(stage)}</td><td>${list.length}</td><td>$${amount.toLocaleString()}</td></tr>`;
    })
    .join("");

  const taskRows = overdueTasks
    .map((t) => `<tr><td><a href="${esc(t.sourceRef)}">${esc(t.title)}</a></td><td>${esc(t.dueDate ?? "")}</td><td>${esc(t.status ?? "")}</td></tr>`)
    .join("");

  const ticketRows = openTickets
    .slice(0, 50)
    .map((t) => `<tr><td><a href="${esc(t.sourceRef)}">${esc(t.title)}</a></td><td>${esc(t.status ?? "")}</td><td>${esc(t.payload.hs_ticket_priority ?? "")}</td></tr>`)
    .join("");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>HubSpot spike dashboard</title>
<style>
  body{font-family:system-ui,sans-serif;margin:2rem auto;max-width:60rem;color:#111}
  .stats{display:flex;gap:1rem;flex-wrap:wrap}
  .stat{border:1px solid #ddd;border-radius:8px;padding:1rem 1.5rem;text-align:center}
  .stat .n{font-size:1.8rem;font-weight:700}
  table{border-collapse:collapse;width:100%;margin:.5rem 0 2rem}
  th,td{text-align:left;padding:.4rem .6rem;border-bottom:1px solid #eee}
  h1{font-size:1.3rem} h2{font-size:1.05rem;margin-top:2rem}
  .meta{color:#666;font-size:.85rem}
</style></head><body>
<h1>HubSpot spike dashboard (E1)</h1>
<p class="meta">Pulled ${esc(pull.pulledAt)} · ${pull.items.length} items · cursor ${esc(pull.cursor)}</p>
<div class="stats">${counts}</div>
<h2>Deals by stage</h2>
<table><tr><th>Stage</th><th>Count</th><th>Amount</th></tr>${stageRows || "<tr><td colspan=3>none</td></tr>"}</table>
<h2>Overdue tasks (${overdueTasks.length})</h2>
<table><tr><th>Task</th><th>Due</th><th>Status</th></tr>${taskRows || "<tr><td colspan=3>none</td></tr>"}</table>
<h2>Open tickets (${openTickets.length})</h2>
<table><tr><th>Ticket</th><th>Stage</th><th>Priority</th></tr>${ticketRows || "<tr><td colspan=3>none</td></tr>"}</table>
</body></html>`;

  writeFileSync(OUT, html);
  console.log(`Wrote ${OUT} — open it in a browser.`);
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

main();
