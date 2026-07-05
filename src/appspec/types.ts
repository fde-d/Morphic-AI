import { z } from "zod";
import { DEFAULT_VIEW_SPEC, ViewSpec } from "../viewspec/types.js";

export const APP_SPEC_VERSION = 1;

export const AppActionSpec = z.object({
  name: z.string().min(1),
  label: z.string().min(1).max(48).optional(),
  params: z.record(z.unknown()).default({}),
});
export type AppActionSpec = z.infer<typeof AppActionSpec>;

export const AppViewSpec = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(40),
  spec: ViewSpec,
});
export type AppViewSpec = z.infer<typeof AppViewSpec>;

export const AppSpec = z.object({
  specVersion: z.literal(APP_SPEC_VERSION),
  vendorId: z.string().min(1),
  title: z.string().min(1).max(80),
  defaultViewId: z.string().min(1),
  views: z.array(AppViewSpec).min(1),
  actions: z.array(AppActionSpec).default([]),
});
export type AppSpec = z.infer<typeof AppSpec>;

export function defaultAppSpec(vendorId = "gmail", title = "Action queue"): AppSpec {
  return AppSpec.parse({
    specVersion: APP_SPEC_VERSION,
    vendorId,
    title,
    defaultViewId: "queue",
    views: [{ id: "queue", label: DEFAULT_VIEW_SPEC.title, spec: DEFAULT_VIEW_SPEC }],
    actions: [],
  });
}
