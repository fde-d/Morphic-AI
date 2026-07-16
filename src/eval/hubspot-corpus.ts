import { readFile } from "node:fs/promises";
import { z } from "zod";
import { Item as ItemSchema, type Item } from "../spine/item.js";

// Frozen HubSpot eval corpus (E6). Each JSONL row is a neutral Item plus the
// expected manifest label. This mirrors the Gmail corpus while staying honest
// about HubSpot's non-email shape.

const LabeledHubSpotRow = ItemSchema.and(z.object({ label: z.string().min(1) }));

export interface HubSpotCorpusEntry {
  item: Item;
  label: string;
}

export async function loadHubSpotCorpus(path: string): Promise<HubSpotCorpusEntry[]> {
  const raw = await readFile(path, "utf8");
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);

  return lines.map((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`HubSpot corpus ${path}:${i + 1} is not valid JSON`);
    }
    const row = LabeledHubSpotRow.parse(parsed) as Item & { label: string };
    const { label, ...item } = row;
    return { item, label };
  });
}
