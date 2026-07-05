import { HUBSPOT_WRITE_ACTIONS } from "../connectors/hubspot/executors.js";
import { DEFAULT_VIEW_SPEC, type ViewSpec } from "../viewspec/types.js";
import { applyOverlay, type OverlayDrop, type OverlayOp } from "../appspec/overlay.js";
import { AppSpec, defaultAppSpec, type AppActionSpec, type AppViewSpec } from "../appspec/types.js";
import { validateAppSpec, type FailedAppView } from "../appspec/validate.js";
import type { InterviewSession, QuestionTree } from "./types.js";
import { answerMap } from "./session.js";

export interface CompileResult {
  spec: AppSpec;
  failedViews: FailedAppView[];
  overlayDrops: OverlayDrop[];
  fallbackUsed: boolean;
}

export function compileInterview(
  tree: QuestionTree,
  session: InterviewSession,
  overlay: readonly OverlayOp[] = [],
): CompileResult {
  if (session.vendorId !== tree.vendorId || session.treeVersion !== tree.treeVersion) {
    return {
      spec: defaultAppSpec(tree.vendorId, `${tree.title} default`),
      failedViews: [{ id: "session", label: tree.title, reason: "Session does not match the current question tree." }],
      overlayDrops: [],
      fallbackUsed: true,
    };
  }

  const answers = answerMap(session);
  const hero = single(answers.get("hero")?.value) ?? "deadlines";
  const workflow = single(answers.get("workflow")?.value) ?? "pipeline";
  const actionNames = many(answers.get("actions")?.value);
  const rawSpec = {
    specVersion: 1,
    vendorId: tree.vendorId,
    title: appTitle(workflow),
    defaultViewId: heroViewId(hero),
    views: dedupeViews([heroView(hero), supportView(workflow)]),
    actions: compileActions(actionNames),
  };

  const fallback = defaultAppSpec(tree.vendorId, "HubSpot default app");
  const validated = validateAppSpec(rawSpec, fallback);
  const overlaid = applyOverlay(validated.spec, overlay);
  return {
    spec: overlaid.spec,
    failedViews: validated.failedViews,
    overlayDrops: overlaid.dropped,
    fallbackUsed: validated.fallbackUsed,
  };
}

function heroView(hero: string): AppViewSpec {
  if (hero === "replies") {
    return {
      id: "waiting",
      label: "Waiting on me",
      spec: {
        ...DEFAULT_VIEW_SPEC,
        title: "Waiting on me",
        layout: "list",
        filter: { classes: ["needs_reply"] },
        groupBy: "senderImportance",
        sort: { field: "receivedAt", direction: "desc" },
      },
    };
  }
  if (hero === "confidence") {
    return {
      id: "review",
      label: "Needs review",
      spec: {
        ...DEFAULT_VIEW_SPEC,
        title: "Needs review",
        layout: "table",
        filter: { bands: ["medium", "low"] },
        groupBy: "band",
        sort: { field: "confidence", direction: "asc" },
      },
    };
  }
  return {
    id: "deadlines",
    label: "Deadlines",
    spec: {
      ...DEFAULT_VIEW_SPEC,
      title: "Deadlines",
      layout: "calendar",
      filter: { classes: ["needs_action"], hasDueDate: true },
      groupBy: "dueDate",
      sort: { field: "dueDate", direction: "asc" },
    },
  };
}

function supportView(workflow: string): AppViewSpec {
  const label = workflow === "support" ? "Support handoffs" : workflow === "ops" ? "Ops cleanup" : "Pipeline follow-ups";
  return {
    id: "followups",
    label,
    spec: {
      ...DEFAULT_VIEW_SPEC,
      title: label,
      layout: "board",
      filter: { classes: ["needs_reply", "needs_action"] },
      groupBy: "actionClass",
      sort: { field: "dueDate", direction: "asc" },
    },
  };
}

function compileActions(names: readonly string[]): AppActionSpec[] {
  const allowed = new Set(HUBSPOT_WRITE_ACTIONS.map((action) => action.name));
  const requested = names.filter((name) => allowed.has(name));
  return requested.map((name) => ({
    name,
    label: actionLabel(name),
    params: name === "update-deal-stage" ? { stage: "closedwon" } : {},
  }));
}

function appTitle(workflow: string): string {
  if (workflow === "support") return "HubSpot support console";
  if (workflow === "ops") return "HubSpot ops console";
  return "HubSpot pipeline console";
}

function heroViewId(hero: string): string {
  if (hero === "replies") return "waiting";
  if (hero === "confidence") return "review";
  return "deadlines";
}

function actionLabel(name: string): string {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function single(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function many(value: string | string[] | undefined): string[] {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

function dedupeViews(views: AppViewSpec[]): AppViewSpec[] {
  const byId = new Map<string, AppViewSpec>();
  for (const view of views) byId.set(view.id, view);
  return [...byId.values()];
}
