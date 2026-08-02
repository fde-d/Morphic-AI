import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { createSession } from "./interview-session-new.js";

const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  dirs.length = 0;
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "morphic-interview-"));
  dirs.push(dir);
  return dir;
}

describe("createSession", () => {
  it("creates a numbered session file with provided context and placeholders", async () => {
    const dir = await tempDir();
    const result = await createSession({
      dir,
      date: "2026-07-08",
      tool: "HubSpot",
      role: "Sales Follow-up",
      person: "Founder",
    });

    expect(result.path.endsWith("01-hubspot-sales-follow-up.md")).toBe(true);
    const text = await readFile(result.path, "utf8");
    expect(text).toContain("# FDE Interview Session - 2026-07-08 - HubSpot - Sales Follow-up");
    expect(text).toContain("- Person: Founder");
    expect(text).toContain("- Tool: HubSpot");
    expect(text).toContain("- Empty state: TODO");
    expect(text).toContain("> TODO");
  });

  it("increments from existing numbered session files", async () => {
    const dir = await tempDir();
    await createSession({ dir, date: "2026-07-08", tool: "Gmail", role: "Inbox" });
    const result = await createSession({ dir, date: "2026-07-08", tool: "Zendesk", role: "Support Queue" });

    expect(result.path.endsWith("02-zendesk-support-queue.md")).toBe(true);
  });

  it("requires a date, tool, and role", async () => {
    const dir = await tempDir();
    await expect(createSession({ dir, date: "July 8", tool: "HubSpot", role: "Sales" })).rejects.toThrow(
      "--date must be YYYY-MM-DD",
    );
    await expect(createSession({ dir, date: "2026-07-08", tool: "", role: "Sales" })).rejects.toThrow(
      "--tool is required",
    );
    await expect(createSession({ dir, date: "2026-07-08", tool: "HubSpot", role: "" })).rejects.toThrow(
      "--role is required",
    );
  });
});
