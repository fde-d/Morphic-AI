import { DEFAULT_VIEW_SPEC, type ViewSpec } from "../viewspec/types.js";
import type { AppSpec } from "./types.js";
import type { OverlayOp } from "./overlay.js";

export function mockRefinement(text: string, spec: AppSpec, activeViewId: string): OverlayOp | null {
  const normalized = text.trim();
  if (!normalized) return null;
  const lower = normalized.toLowerCase();

  if (lower.startsWith("add a view") || lower.startsWith("add view")) {
    return {
      id: opId("add-view", spec.views.length + 1),
      kind: "add-view",
      view: {
        id: uniqueViewId(spec, "deadlines"),
        label: "Deadlines",
        spec: deadlineView(),
      },
    };
  }

  const renameMatch = normalized.match(/^rename(?: this view)? to (.+)$/i);
  if (renameMatch?.[1]) {
    return {
      id: opId("rename-view", spec.views.length + 1),
      kind: "rename-view",
      viewId: activeViewId,
      label: capLabel(renameMatch[1]),
    };
  }

  return null;
}

function deadlineView(): ViewSpec {
  return {
    ...DEFAULT_VIEW_SPEC,
    title: "Deadlines",
    layout: "calendar",
    filter: { classes: ["needs_action"], hasDueDate: true },
    groupBy: "dueDate",
    sort: { field: "dueDate", direction: "asc" },
  };
}

function uniqueViewId(spec: AppSpec, base: string): string {
  const ids = new Set(spec.views.map((view) => view.id));
  if (!ids.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}`;
    if (!ids.has(candidate)) return candidate;
  }
}

function capLabel(label: string): string {
  const clean = label.trim().replace(/\s+/g, " ");
  return clean.length <= 40 ? clean : clean.slice(0, 37).trimEnd() + "...";
}

function opId(kind: string, n: number): string {
  return `${kind}-${n}-${Date.now().toString(36)}`;
}
