import { useMemo, useState, type ReactNode } from "react";
import type { ActionDef } from "../../manifest/schema.js";
import type { ClassifiedEmail } from "../../spine/types.js";
import { applyViewSpec } from "../../viewspec/apply.js";
import type { OverlayDrop } from "../../appspec/overlay.js";
import type { AppSpec } from "../../appspec/types.js";
import type { FailedAppView } from "../../appspec/validate.js";
import { enumParamChips } from "../action-param-format.js";
import { ActionCard } from "./ActionCard.js";
import { NLBar } from "./NLBar.js";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface Props {
  spec: AppSpec;
  emails: ClassifiedEmail[];
  actionDefs: readonly ActionDef[];
  failedViews: readonly FailedAppView[];
  overlayDrops: readonly OverlayDrop[];
  onRefine: (text: string, activeViewId: string) => void;
  onRevise: () => void;
}

export function GeneratedAppShell({
  spec,
  emails,
  actionDefs,
  failedViews,
  overlayDrops,
  onRefine,
  onRevise,
}: Props) {
  const [activeViewId, setActiveViewId] = useState(spec.defaultViewId);
  const activeView = spec.views.find((view) => view.id === activeViewId) ?? spec.views[0]!;
  const view = useMemo(() => applyViewSpec(activeView.spec, emails), [activeView.spec, emails]);

  return (
    <section className="space-y-4" aria-label={spec.title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight">{spec.title}</h2>
            <Badge variant="secondary">{spec.vendorId}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">Generated from the interview spec sheet.</p>
        </div>
        <Button variant="outline" onClick={onRevise}>Revise spec</Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <NLBar onInstruction={(text) => onRefine(text, activeView.id)} />
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Generated views">
            {spec.views.map((tab) => (
              <Button
                key={tab.id}
                variant={tab.id === activeView.id ? "default" : "outline"}
                size="sm"
                className="shrink-0"
                onClick={() => setActiveViewId(tab.id)}
                role="tab"
                aria-selected={tab.id === activeView.id}
              >
                {tab.label}
              </Button>
            ))}
            {failedViews.map((failed) => (
              <Badge key={failed.id} variant="destructive" className="h-9 rounded-md px-3">
                {failed.label}
              </Badge>
            ))}
          </div>

          {failedViews.length > 0 && (
            <Alert role="status">
              <AlertTitle className="m-0 text-sm">
                {failedViews.length} view could not compile. The valid views are still available.
              </AlertTitle>
            </Alert>
          )}
          {overlayDrops.length > 0 && (
            <Alert role="status">
              <AlertTitle className="m-0 text-sm">
                {overlayDrops.length} refinement no longer applied after recompiling.
              </AlertTitle>
            </Alert>
          )}

          <GeneratedView title={view.title} total={view.total}>
            {view.total === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground" role="status">
                No items match this generated view. Revise the spec or switch tabs.
              </p>
            ) : (
              <div className={cn((view.layout === "board" || view.layout === "calendar") && "grid gap-4 md:grid-cols-2")}>
                {view.groups.map((group) => (
                  <div className="mb-4 flex flex-col gap-2" key={group.key}>
                    {view.groups.length > 1 && (
                      <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{group.label}</h3>
                    )}
                    {group.emails.map((email) => (
                      <ActionCard key={email.id} email={email} readOnly />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </GeneratedView>
        </div>
        <ActionPanel actions={spec.actions} actionDefs={actionDefs} />
      </div>
    </section>
  );
}

function GeneratedView({ title, total, children }: { title: string; total: number; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-baseline gap-2">
        <h3 className="text-base font-semibold">{title}</h3>
        <span className="text-sm text-muted-foreground">{total} {total === 1 ? "item" : "items"}</span>
      </div>
      {children}
    </div>
  );
}

function ActionPanel({ actions, actionDefs }: { actions: AppSpec["actions"]; actionDefs: readonly ActionDef[] }) {
  const defs = new Map(actionDefs.map((def) => [def.name, def]));
  return (
    <Card>
      <CardHeader>
        <h3 className="text-sm font-semibold">Safe actions</h3>
      </CardHeader>
      <CardContent className="space-y-3">
        {actions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No safe writes in this app yet.</p>
        ) : (
          actions.map((action) => {
            const def = defs.get(action.name);
            return (
              <div key={action.name} className="rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{action.label ?? action.name}</span>
                  <Badge variant="outline">safe-write</Badge>
                </div>
                {def?.params.map((param) => {
                  const chips = enumParamChips(param);
                  if (chips.length === 0) return null;
                  const selected = action.params[param.name];
                  return (
                    <div className="mt-2" key={param.name}>
                      <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">{param.name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {chips.map((chip) => (
                          <Badge key={chip.value} variant={chip.value === selected ? "default" : "secondary"}>
                            {chip.label}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
