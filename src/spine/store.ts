import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { ClassifiedEmail } from "./types.js";

// ============================================================================
// The spine store: the persisted set of classified emails the app reads from.
// Holds metadata + classification only — ClassifiedEmail carries no body, so the
// no-bodies invariant is structural (there is nothing to leak). Dedupes on
// message id (design decision 2) and remembers the ingest cursor so a restart
// resumes incremental sync instead of re-reading the whole inbox.
// ============================================================================

export interface SpineSnapshot {
  emails: ClassifiedEmail[];
  cursor?: string;
  syncedAt?: string;
}

export interface SpineStore {
  all(): ClassifiedEmail[];
  get(id: string): ClassifiedEmail | undefined;
  cursor(): string | undefined;
  syncedAt(): string | undefined;
  // Insert or replace by message id. Returns how many were newly added.
  upsert(emails: readonly ClassifiedEmail[]): { added: number };
  // Drop an email from the spine (T7 archive/done). Returns whether it existed.
  remove(id: string): boolean;
  // Snooze an email until `until` (ISO). Returns whether it existed.
  setSnooze(id: string, until: string): boolean;
  setCursor(cursor: string): void;
  markSynced(at?: string): void;
  replace(snapshot: SpineSnapshot): void;
}

// In-memory store — the tested core. The file store is a thin persistence wrapper.
export class InMemorySpineStore implements SpineStore {
  private readonly byId = new Map<string, ClassifiedEmail>();
  private _cursor?: string;
  private _syncedAt?: string;

  constructor(snapshot?: SpineSnapshot) {
    for (const e of snapshot?.emails ?? []) this.byId.set(e.id, e);
    this._cursor = snapshot?.cursor;
    this._syncedAt = snapshot?.syncedAt;
  }

  all(): ClassifiedEmail[] {
    return [...this.byId.values()];
  }
  get(id: string): ClassifiedEmail | undefined {
    return this.byId.get(id);
  }
  cursor(): string | undefined {
    return this._cursor;
  }
  syncedAt(): string | undefined {
    return this._syncedAt;
  }

  upsert(emails: readonly ClassifiedEmail[]): { added: number } {
    let added = 0;
    for (const e of emails) {
      if (!this.byId.has(e.id)) added += 1;
      this.byId.set(e.id, e);
    }
    return { added };
  }

  remove(id: string): boolean {
    return this.byId.delete(id);
  }

  setSnooze(id: string, until: string): boolean {
    const e = this.byId.get(id);
    if (!e) return false;
    this.byId.set(id, { ...e, snoozedUntil: until });
    return true;
  }

  setCursor(cursor: string): void {
    this._cursor = cursor;
  }
  markSynced(at: string = new Date().toISOString()): void {
    this._syncedAt = at;
  }

  replace(snapshot: SpineSnapshot): void {
    this.byId.clear();
    for (const e of snapshot.emails) this.byId.set(e.id, e);
    this._cursor = snapshot.cursor;
    this._syncedAt = snapshot.syncedAt;
  }

  snapshot(): SpineSnapshot {
    return { emails: this.all(), cursor: this._cursor, syncedAt: this._syncedAt };
  }
}

// Persists the in-memory store to a JSON file after every mutation. Single-user
// v1; swap for a real DB behind the same interface later.
export class JsonFileSpineStore implements SpineStore {
  private readonly mem: InMemorySpineStore;

  constructor(private readonly path: string) {
    this.mem = new InMemorySpineStore(load(path));
  }

  all(): ClassifiedEmail[] {
    return this.mem.all();
  }
  get(id: string): ClassifiedEmail | undefined {
    return this.mem.get(id);
  }
  cursor(): string | undefined {
    return this.mem.cursor();
  }
  syncedAt(): string | undefined {
    return this.mem.syncedAt();
  }

  upsert(emails: readonly ClassifiedEmail[]): { added: number } {
    const r = this.mem.upsert(emails);
    this.save();
    return r;
  }
  remove(id: string): boolean {
    const existed = this.mem.remove(id);
    if (existed) this.save();
    return existed;
  }
  setSnooze(id: string, until: string): boolean {
    const existed = this.mem.setSnooze(id, until);
    if (existed) this.save();
    return existed;
  }
  setCursor(cursor: string): void {
    this.mem.setCursor(cursor);
    this.save();
  }
  markSynced(at?: string): void {
    this.mem.markSynced(at);
    this.save();
  }
  replace(snapshot: SpineSnapshot): void {
    this.mem.replace(snapshot);
    this.save();
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.mem.snapshot(), null, 2), "utf8");
  }
}

function load(path: string): SpineSnapshot | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as SpineSnapshot;
  } catch {
    return undefined; // corrupt/partial file → start fresh rather than crash
  }
}
