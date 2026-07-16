import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { demoEmails, writeDemoSpine } from "./seed.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "morphic-demo-seed-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("demo seed", () => {
  it("builds valid body-free classified demo emails", () => {
    const emails = demoEmails();

    expect(emails).toHaveLength(6);
    expect(emails.some((email) => email.classification.actionClass === "needs_reply")).toBe(true);
    expect(emails.some((email) => email.classification.actionClass === "needs_action")).toBe(true);
    expect(emails.some((email) => email.classification.actionClass === "fyi")).toBe(true);
    expect(emails.some((email) => email.classification.actionClass === "ignore")).toBe(true);
    expect(JSON.stringify(emails)).not.toContain('"body"');
  });

  it("writes the demo spine when no local spine exists", () => {
    const root = tempRoot();

    const result = writeDemoSpine({ cwd: root });

    expect(result.written).toBe(true);
    expect(result.count).toBe(6);
    expect(existsSync(join(root, "data", "spine.json"))).toBe(true);
    const snapshot = JSON.parse(readFileSync(join(root, "data", "spine.json"), "utf8")) as {
      emails: unknown[];
      syncedAt?: string;
    };
    expect(snapshot.emails).toHaveLength(6);
    expect(snapshot.syncedAt).toBe("2026-07-08T16:00:00.000Z");
  });

  it("refuses to overwrite an existing spine without confirmation", () => {
    const root = tempRoot();
    const out = join(root, "data", "spine.json");
    writeDemoSpine({ cwd: root });

    const result = writeDemoSpine({ cwd: root });

    expect(result.refused).toBe(true);
    expect(result.written).toBe(false);
    expect(readFileSync(out, "utf8")).toContain("demo-professor-lab");
  });

  it("overwrites an existing spine only when confirmed", () => {
    const root = tempRoot();
    const out = join(root, "data", "spine.json");
    writeDemoSpine({ cwd: root });
    writeFileSync(out, '{"emails":[]}');

    const result = writeDemoSpine({ cwd: root, overwrite: true });

    expect(result.written).toBe(true);
    expect(readFileSync(out, "utf8")).toContain("demo-professor-lab");
  });
});
