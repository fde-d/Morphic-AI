import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { PushSubscriptionJson } from "./types.js";

// ============================================================================
// Notify state: push subscriptions + which emails were already pushed + when
// the last daily digest went out. Kept out of the spine on purpose — sync
// upserts replace spine records wholesale, and a re-classified email must not
// forget it was already notified (that would re-push on every sync).
// Same in-memory-core + JSON-file-wrapper shape as the spine store.
// ============================================================================

export interface NotifySnapshot {
  subscriptions: PushSubscriptionJson[];
  notifiedIds: string[];
  digestSentAt?: string;
}

export interface NotifyState {
  subscriptions(): PushSubscriptionJson[];
  // Insert or replace by endpoint. Returns whether it was newly added.
  addSubscription(sub: PushSubscriptionJson): boolean;
  removeSubscription(endpoint: string): boolean;
  notifiedIds(): ReadonlySet<string>;
  markNotified(ids: readonly string[]): void;
  digestSentAt(): string | undefined;
  markDigestSent(at?: string): void;
}

export class InMemoryNotifyState implements NotifyState {
  private readonly byEndpoint = new Map<string, PushSubscriptionJson>();
  private readonly notified = new Set<string>();
  private _digestSentAt?: string;

  constructor(snapshot?: NotifySnapshot) {
    for (const s of snapshot?.subscriptions ?? []) this.byEndpoint.set(s.endpoint, s);
    for (const id of snapshot?.notifiedIds ?? []) this.notified.add(id);
    this._digestSentAt = snapshot?.digestSentAt;
  }

  subscriptions(): PushSubscriptionJson[] {
    return [...this.byEndpoint.values()];
  }
  addSubscription(sub: PushSubscriptionJson): boolean {
    const added = !this.byEndpoint.has(sub.endpoint);
    this.byEndpoint.set(sub.endpoint, sub);
    return added;
  }
  removeSubscription(endpoint: string): boolean {
    return this.byEndpoint.delete(endpoint);
  }

  notifiedIds(): ReadonlySet<string> {
    return this.notified;
  }
  markNotified(ids: readonly string[]): void {
    for (const id of ids) this.notified.add(id);
  }

  digestSentAt(): string | undefined {
    return this._digestSentAt;
  }
  markDigestSent(at: string = new Date().toISOString()): void {
    this._digestSentAt = at;
  }

  snapshot(): NotifySnapshot {
    return {
      subscriptions: this.subscriptions(),
      notifiedIds: [...this.notified],
      digestSentAt: this._digestSentAt,
    };
  }
}

// Persists to a JSON file after every mutation, like JsonFileSpineStore.
export class JsonFileNotifyState implements NotifyState {
  private readonly mem: InMemoryNotifyState;

  constructor(private readonly path: string) {
    this.mem = new InMemoryNotifyState(load(path));
  }

  subscriptions(): PushSubscriptionJson[] {
    return this.mem.subscriptions();
  }
  addSubscription(sub: PushSubscriptionJson): boolean {
    const added = this.mem.addSubscription(sub);
    this.save();
    return added;
  }
  removeSubscription(endpoint: string): boolean {
    const existed = this.mem.removeSubscription(endpoint);
    if (existed) this.save();
    return existed;
  }
  notifiedIds(): ReadonlySet<string> {
    return this.mem.notifiedIds();
  }
  markNotified(ids: readonly string[]): void {
    if (ids.length === 0) return;
    this.mem.markNotified(ids);
    this.save();
  }
  digestSentAt(): string | undefined {
    return this.mem.digestSentAt();
  }
  markDigestSent(at?: string): void {
    this.mem.markDigestSent(at);
    this.save();
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.mem.snapshot(), null, 2), "utf8");
  }
}

function load(path: string): NotifySnapshot | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as NotifySnapshot;
  } catch {
    return undefined; // corrupt/partial file → start fresh rather than crash
  }
}
