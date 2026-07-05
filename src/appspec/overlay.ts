import { z } from "zod";
import { AppSpec, AppViewSpec, type AppSpec as AppSpecType } from "./types.js";

export const RenameViewOp = z.object({
  id: z.string().min(1),
  kind: z.literal("rename-view"),
  viewId: z.string().min(1),
  label: z.string().min(1).max(40),
});

export const SetDefaultViewOp = z.object({
  id: z.string().min(1),
  kind: z.literal("set-default-view"),
  viewId: z.string().min(1),
});

export const AddViewOp = z.object({
  id: z.string().min(1),
  kind: z.literal("add-view"),
  view: AppViewSpec,
});

export const OverlayOp = z.discriminatedUnion("kind", [RenameViewOp, SetDefaultViewOp, AddViewOp]);
export type OverlayOp = z.infer<typeof OverlayOp>;

export interface OverlayDrop {
  opId: string;
  reason: string;
}

export interface OverlayResult {
  spec: AppSpecType;
  dropped: OverlayDrop[];
}

export function applyOverlay(base: AppSpecType, ops: readonly OverlayOp[]): OverlayResult {
  let spec = AppSpec.parse(base);
  const dropped: OverlayDrop[] = [];

  for (const op of ops) {
    if (op.kind === "add-view") {
      const withoutExisting = spec.views.filter((view) => view.id !== op.view.id);
      spec = AppSpec.parse({
        ...spec,
        views: [...withoutExisting, op.view],
        defaultViewId: spec.defaultViewId === op.view.id ? op.view.id : spec.defaultViewId,
      });
      continue;
    }

    const index = spec.views.findIndex((view) => view.id === op.viewId);
    if (index === -1) {
      dropped.push({ opId: op.id, reason: `View "${op.viewId}" no longer exists.` });
      continue;
    }

    if (op.kind === "rename-view") {
      const nextViews = [...spec.views];
      nextViews[index] = { ...nextViews[index]!, label: op.label, spec: { ...nextViews[index]!.spec, title: op.label } };
      spec = AppSpec.parse({ ...spec, views: nextViews });
    } else if (op.kind === "set-default-view") {
      spec = AppSpec.parse({ ...spec, defaultViewId: op.viewId });
    }
  }

  return { spec, dropped };
}
