import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { InMemoryNotifyState, JsonFileNotifyState } from "./state.js";
import type { PushSubscriptionJson } from "./types.js";

function sub(endpoint: string): PushSubscriptionJson {
  return { endpoint, keys: { p256dh: "p", auth: "a" } };
}

describe("InMemoryNotifyState", () => {
  it("dedupes subscriptions on endpoint", () => {
    const s = new InMemoryNotifyState();
    expect(s.addSubscription(sub("https://push/1"))).toBe(true);
    expect(s.addSubscription(sub("https://push/1"))).toBe(false); // replace, not add
    expect(s.subscriptions()).toHaveLength(1);
  });

  it("removes subscriptions by endpoint", () => {
    const s = new InMemoryNotifyState();
    s.addSubscription(sub("https://push/1"));
    expect(s.removeSubscription("https://push/1")).toBe(true);
    expect(s.removeSubscription("https://push/1")).toBe(false);
    expect(s.subscriptions()).toHaveLength(0);
  });

  it("accumulates notified ids", () => {
    const s = new InMemoryNotifyState();
    s.markNotified(["a", "b"]);
    s.markNotified(["b", "c"]);
    expect([...s.notifiedIds()].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("JsonFileNotifyState", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  function tempPath(): string {
    const dir = mkdtempSync(join(tmpdir(), "notify-state-"));
    dirs.push(dir);
    return join(dir, "notify.json");
  }

  it("persists everything across a restart", () => {
    const path = tempPath();
    const first = new JsonFileNotifyState(path);
    first.addSubscription(sub("https://push/1"));
    first.markNotified(["a"]);
    first.markDigestSent("2026-07-01T08:00:00Z");

    const reloaded = new JsonFileNotifyState(path);
    expect(reloaded.subscriptions()).toEqual([sub("https://push/1")]);
    expect(reloaded.notifiedIds().has("a")).toBe(true);
    expect(reloaded.digestSentAt()).toBe("2026-07-01T08:00:00Z");
  });

  it("starts fresh from a corrupt file instead of crashing", () => {
    const path = tempPath();
    writeFileSync(path, "{ not json", "utf8");
    const s = new JsonFileNotifyState(path);
    expect(s.subscriptions()).toEqual([]);
    expect(s.digestSentAt()).toBeUndefined();
  });
});
