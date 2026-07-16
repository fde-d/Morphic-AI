import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { wipeLocalData } from "./local-data-wipe.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "morphic-wipe-"));
  roots.push(root);
  mkdirSync(join(root, "data"));
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("wipeLocalData", () => {
  it("previews local app data without deleting it", () => {
    const root = tempRoot();
    writeFileSync(join(root, "data", "spine.json"), "{}");

    const result = wipeLocalData({ cwd: root, dryRun: true });

    expect(result.entries.find((entry) => entry.file === "data/spine.json")).toMatchObject({
      existed: true,
      removed: false,
    });
    expect(readFileSync(join(root, "data", "spine.json"), "utf8")).toBe("{}");
  });

  it("deletes known local data files but leaves secrets/env alone", () => {
    const root = tempRoot();
    writeFileSync(join(root, "data", "spine.json"), "{}");
    writeFileSync(join(root, "data", "notify.json"), "{}");
    writeFileSync(join(root, ".env"), "COMPOSIO_API_KEY=secret\n");

    const result = wipeLocalData({ cwd: root });

    expect(result.entries.filter((entry) => entry.removed).map((entry) => entry.file)).toEqual([
      "data/spine.json",
      "data/notify.json",
    ]);
    expect(result.entries.some((entry) => entry.file === "data/.api-token" && !entry.existed)).toBe(true);
    expect(readFileSync(join(root, ".env"), "utf8")).toContain("COMPOSIO_API_KEY=secret");
    expect(result.warnings.join("\n")).toContain("Composio-managed accounts");
  });

  it("refuses caller-supplied paths outside data", () => {
    const root = tempRoot();

    expect(() => wipeLocalData({ cwd: root, files: [".env"] })).toThrow(/outside data/);
  });

  it("refuses to remove directories", () => {
    const root = tempRoot();
    mkdirSync(join(root, "data", "spine.json"));

    const result = wipeLocalData({ cwd: root });

    expect(result.entries.find((entry) => entry.file === "data/spine.json")).toMatchObject({
      existed: true,
      removed: false,
      error: "refusing to remove a directory",
    });
  });
});
