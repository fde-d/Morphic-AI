import { AppSpec } from "../appspec/types.js";
import { OverlayOp } from "../appspec/overlay.js";
import { InterviewSession } from "./types.js";

const SESSION_PREFIX = "morphic.elicit.session.";
const APP_PREFIX = "morphic.appspec.";
const OVERLAY_PREFIX = "morphic.appspec.overlay.";

export function saveInterviewSession(session: InterviewSession): void {
  safeSet(SESSION_PREFIX + session.vendorId, JSON.stringify(session));
}

export function loadInterviewSession(vendorId: string): InterviewSession | null {
  return safeLoad(SESSION_PREFIX + vendorId, InterviewSession);
}

export function clearInterviewSession(vendorId: string): void {
  safeRemove(SESSION_PREFIX + vendorId);
}

export function saveAppSpec(spec: AppSpec): void {
  safeSet(APP_PREFIX + spec.vendorId, JSON.stringify(spec));
}

export function loadAppSpec(vendorId: string): AppSpec | null {
  return safeLoad(APP_PREFIX + vendorId, AppSpec);
}

export function saveOverlay(vendorId: string, ops: readonly OverlayOp[]): void {
  safeSet(OVERLAY_PREFIX + vendorId, JSON.stringify(ops));
}

export function loadOverlay(vendorId: string): OverlayOp[] {
  const raw = safeGet(OVERLAY_PREFIX + vendorId);
  if (!raw) return [];
  try {
    const parsed = OverlayOp.array().safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Corrupt overlays get cleared. The compiled base app remains intact.
  }
  safeRemove(OVERLAY_PREFIX + vendorId);
  return [];
}

function safeLoad<T>(key: string, schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } }): T | null {
  const raw = safeGet(key);
  if (!raw) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Fall through and clear.
  }
  safeRemove(key);
  return null;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode / quota / no storage. The in-memory state still works.
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to do.
  }
}
