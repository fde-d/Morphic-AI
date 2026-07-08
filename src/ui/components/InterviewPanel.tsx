import { useEffect, useState } from "react";
import type { AppSpec } from "../../appspec/types.js";
import type { InterviewSession, QuestionTree } from "../../elicit/types.js";
import { completedStepCount, currentStep } from "../../elicit/session.js";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  tree: QuestionTree;
  session: InterviewSession;
  preview: AppSpec;
  agentNote: string | null;
  onAnswer: (stepId: string, value: string | string[]) => void;
  onSkip: (stepId: string) => void;
  onBuild: () => void;
}

export function InterviewPanel({ tree, session, preview, agentNote, onAnswer, onSkip, onBuild }: Props) {
  const step = currentStep(tree, session);
  const completed = completedStepCount(tree, session);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setText("");
    setSelected([]);
  }, [step?.id]);

  if (!step) {
    return (
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader>
            <Badge variant="secondary" className="w-fit">Spec ready</Badge>
            <h2 className="text-lg font-semibold">{preview.title}</h2>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>{preview.views.length} views and {preview.actions.length} safe actions compiled from stored answers.</p>
            <p>Real question-tree content can replace the stub without changing this compile path.</p>
          </CardContent>
          <CardFooter>
            <Button onClick={onBuild}>Build app</Button>
          </CardFooter>
        </Card>
        <SpecRail spec={preview} />
      </section>
    );
  }

  const canContinue = step.kind === "text" ? text.trim().length > 0 : selected.length > 0;

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">Step {completed + 1} of {tree.steps.length}</Badge>
            <span>{tree.title}</span>
          </div>
          <h2 className="text-lg font-semibold">{step.prompt}</h2>
          {step.helper && <p className="text-sm text-muted-foreground">{step.helper}</p>}
          {agentNote && (
            <p className="rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" aria-live="polite">
              {agentNote}
            </p>
          )}
        </CardHeader>
        <CardContent>
          {step.kind === "text" ? (
            <textarea
              className="min-h-28 w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-label={step.title}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {step.choices.map((choice) => {
                const active = selected.includes(choice.value);
                return (
                  <Button
                    key={choice.value}
                    type="button"
                    variant={active ? "default" : "outline"}
                    className={cn("min-h-11", step.kind === "multi-choice" && "justify-start")}
                    onClick={() => {
                      if (step.kind === "multi-choice") {
                        setSelected((prev) =>
                          prev.includes(choice.value)
                            ? prev.filter((value) => value !== choice.value)
                            : [...prev, choice.value],
                        );
                      } else {
                        setSelected([choice.value]);
                      }
                    }}
                  >
                    {choice.label}
                  </Button>
                );
              })}
            </div>
          )}
        </CardContent>
        <CardFooter className="justify-between gap-2">
          <Button variant="ghost" onClick={() => onSkip(step.id)}>Skip</Button>
          <Button
            disabled={!canContinue}
            onClick={() => onAnswer(step.id, step.kind === "text" ? text : step.kind === "multi-choice" ? selected : selected[0]!)}
          >
            Continue
          </Button>
        </CardFooter>
      </Card>
      <SpecRail spec={preview} />
    </section>
  );
}

function SpecRail({ spec }: { spec: AppSpec }) {
  return (
    <aside className="rounded-md border bg-card p-4" aria-label="Spec sheet">
      <h3 className="text-sm font-semibold">Spec sheet</h3>
      <div className="mt-3 space-y-3 text-sm">
        <div>
          <p className="text-xs font-medium uppercase text-muted-foreground">Views</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {spec.views.map((view) => (
              <Badge key={view.id} variant="secondary">{view.label}</Badge>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-medium uppercase text-muted-foreground">Actions</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {spec.actions.length === 0 ? (
              <span className="text-muted-foreground">None yet</span>
            ) : (
              spec.actions.map((action) => <Badge key={action.name} variant="outline">{action.label ?? action.name}</Badge>)
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
