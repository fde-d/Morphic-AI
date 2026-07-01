import { ViewSpec } from "../viewspec/types.js";

// Persist the active generated view (T6: "spec is cached and re-applied").
// Holding the spec in localStorage makes a reshaped inbox sticky across reloads
// and restarts — refreshing no longer drops you back to the default queue. Only
// the spec is stored (no email data), and it is re-validated with zod on load so
// a stale or hand-edited value can never reach the renderer.
const KEY = "triage.viewspec.v1";

export function saveViewSpec(spec: ViewSpec): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(spec));
  } catch {
    // Private mode / quota / no storage — a non-persisted view is fine.
  }
}

export function loadViewSpec(): ViewSpec | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = ViewSpec.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Corrupt JSON — fall through and clear it.
  }
  clearViewSpec();
  return null;
}

export function clearViewSpec(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to do.
  }
}
