import { z } from "zod";
import { ViewSpec } from "../viewspec/types.js";
import { AppActionSpec, AppSpec, APP_SPEC_VERSION, defaultAppSpec, type AppViewSpec } from "./types.js";

const RawAppView = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(40),
  spec: z.unknown(),
});

const RawAppSpec = z.object({
  specVersion: z.literal(APP_SPEC_VERSION),
  vendorId: z.string().min(1),
  title: z.string().min(1).max(80),
  defaultViewId: z.string().min(1),
  views: z.array(RawAppView).min(1),
  actions: z.array(AppActionSpec).default([]),
});

export interface FailedAppView {
  id: string;
  label: string;
  reason: string;
}

export interface AppSpecValidation {
  spec: AppSpec;
  failedViews: FailedAppView[];
  fallbackUsed: boolean;
}

export function validateAppSpec(input: unknown, fallback = defaultAppSpec()): AppSpecValidation {
  const parsed = RawAppSpec.safeParse(input);
  if (!parsed.success) {
    return {
      spec: fallback,
      failedViews: [{ id: "app", label: fallback.title, reason: parsed.error.issues[0]?.message ?? "Invalid app spec" }],
      fallbackUsed: true,
    };
  }

  const failedViews: FailedAppView[] = [];
  const views: AppViewSpec[] = [];
  for (const raw of parsed.data.views) {
    const view = ViewSpec.safeParse(raw.spec);
    if (view.success) {
      views.push({ id: raw.id, label: raw.label, spec: view.data });
    } else {
      failedViews.push({
        id: raw.id,
        label: raw.label,
        reason: view.error.issues[0]?.message ?? "Invalid view spec",
      });
    }
  }

  if (views.length === 0) {
    return { spec: fallback, failedViews, fallbackUsed: true };
  }

  const defaultViewId = views.some((view) => view.id === parsed.data.defaultViewId)
    ? parsed.data.defaultViewId
    : views[0]!.id;

  return {
    spec: AppSpec.parse({ ...parsed.data, defaultViewId, views }),
    failedViews,
    fallbackUsed: false,
  };
}
