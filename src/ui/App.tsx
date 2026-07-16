import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  CircleGauge,
  Clock3,
  Database,
  ExternalLink,
  FileText,
  Layers3,
  ListFilter,
  Mail,
  Plug,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unplug,
  Waypoints,
  WandSparkles,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { applyMvpView, humanize } from "../mvp/view.js";
import type {
  MvpActionPreview,
  MvpBootstrap,
  MvpConnectorCatalogItem,
  MvpFocus,
  MvpLayout,
  MvpRecord,
  MvpWorkspace,
} from "../mvp/types.js";
import {
  getMvpBootstrap,
  postMvpActionExecute,
  postMvpActionPreview,
  postMvpConnectorConnect,
  postMvpConnectorCancel,
  postMvpConnectorComplete,
  postMvpConnectorDisconnect,
  postMvpConnectorSync,
  postMvpGenerate,
  postMvpReset,
} from "./api.js";

type LoadState = "loading" | "ready" | "error";

export function App() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [bootstrap, setBootstrap] = useState<MvpBootstrap | null>(null);
  const [workspace, setWorkspace] = useState<MvpWorkspace | null>(null);
  const [activeViewId, setActiveViewId] = useState("attention");
  const [configuring, setConfiguring] = useState(false);
  const [managingConnectors, setManagingConnectors] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [goal, setGoal] = useState("Show the work that needs attention today");
  const [focus, setFocus] = useState<MvpFocus>("attention");
  const [layout, setLayout] = useState<MvpLayout>("board");
  const [preview, setPreview] = useState<MvpActionPreview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authorizationLinks, setAuthorizationLinks] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoadState("loading");
    setError(null);
    try {
      const next = await getMvpBootstrap();
      setBootstrap(next);
      setWorkspace(next.workspace);
      setSourceId(next.workspace?.source.id ?? next.sources[0]?.id ?? "");
      setActiveViewId(next.workspace?.spec.defaultViewId ?? "attention");
      setLoadState("ready");
    } catch {
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loadState !== "ready") return;
    const url = new URL(window.location.href);
    const providerId = url.searchParams.get("morphic_connector");
    if (!providerId) return;
    const status = url.searchParams.get("status");
    url.searchParams.delete("morphic_connector");
    url.searchParams.delete("status");
    url.searchParams.delete("connected_account_id");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setManagingConnectors(true);
    if (status === "failed") {
      setError("The secure sign-in was not completed. You can try again from Connectors.");
      return;
    }
    void completeConnector(providerId);
  }, [loadState]);

  const activeView = useMemo(
    () => workspace?.spec.views.find((view) => view.id === activeViewId) ?? workspace?.spec.views[0],
    [activeViewId, workspace],
  );
  const viewModel = useMemo(
    () => (workspace && activeView ? applyMvpView(activeView, workspace.records) : null),
    [activeView, workspace],
  );
  const attentionCount = workspace?.records.filter((record) => record.judgment.attention).length ?? 0;
  const averageConfidence = workspace?.records.length
    ? Math.round(
        (workspace.records.reduce((sum, record) => sum + record.judgment.confidence, 0) /
          workspace.records.length) *
          100,
      )
    : 0;

  async function generate() {
    if (!sourceId || goal.trim().length < 3) return;
    setBusy("generate");
    setError(null);
    try {
      const next = await postMvpGenerate({ sourceId, goal, focus, layout });
      setWorkspace(next);
      setActiveViewId(next.spec.defaultViewId);
      setConfiguring(false);
      setManagingConnectors(false);
      setPreview(null);
    } catch {
      setError("Morphic could not generate that workspace. Check the goal and try again.");
    } finally {
      setBusy(null);
    }
  }

  async function connectConnector(providerId: string): Promise<boolean> {
    setBusy(`connect:${providerId}`);
    setError(null);
    try {
      const result = await postMvpConnectorConnect(providerId);
      applyBootstrap(result.bootstrap);
      if (result.status === "authorization_required") {
        setAuthorizationLinks((current) => ({
          ...current,
          [providerId]: result.authorization.redirectUrl,
        }));
        window.open(result.authorization.redirectUrl, "_blank", "noopener,noreferrer");
      }
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Morphic could not connect ${providerId}.`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function completeConnector(providerId: string) {
    setBusy(`complete:${providerId}`);
    setError(null);
    try {
      applyBootstrap(await postMvpConnectorComplete(providerId));
      setAuthorizationLinks((current) => {
        const next = { ...current };
        delete next[providerId];
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The secure sign-in is not finished yet.");
    } finally {
      setBusy(null);
    }
  }

  async function cancelConnector(providerId: string) {
    setBusy(`cancel:${providerId}`);
    setError(null);
    try {
      applyBootstrap(await postMvpConnectorCancel(providerId));
      setAuthorizationLinks((current) => {
        const next = { ...current };
        delete next[providerId];
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The sign-in request could not be cancelled.");
    } finally {
      setBusy(null);
    }
  }

  async function syncConnector(connectionId: string) {
    setBusy(`sync:${connectionId}`);
    setError(null);
    try {
      applyBootstrap(await postMvpConnectorSync(connectionId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The connector could not be synced.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnectConnector(connectionId: string) {
    setBusy(`disconnect:${connectionId}`);
    setError(null);
    try {
      applyBootstrap(await postMvpConnectorDisconnect(connectionId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The connector could not be disconnected.");
    } finally {
      setBusy(null);
    }
  }

  function applyBootstrap(next: MvpBootstrap) {
    setBootstrap(next);
    setWorkspace(next.workspace);
    const selectedStillExists = next.sources.some((source) => source.id === sourceId);
    setSourceId(selectedStillExists ? sourceId : next.workspace?.source.id ?? next.sources[0]?.id ?? "");
    if (next.workspace) setActiveViewId(next.workspace.spec.defaultViewId);
  }

  function useConnector(connectionId: string) {
    setSourceId(connectionId);
    setManagingConnectors(false);
    setConfiguring(true);
  }

  async function previewAction(itemId: string, actionName: string) {
    setBusy(`preview:${itemId}`);
    setError(null);
    try {
      setPreview(await postMvpActionPreview(itemId, actionName));
    } catch {
      setError("The action preview could not be created. Nothing was changed.");
    } finally {
      setBusy(null);
    }
  }

  async function executeAction() {
    if (!preview) return;
    setBusy(`execute:${preview.itemId}`);
    setError(null);
    try {
      const next = await postMvpActionExecute(preview.itemId, preview.actionName);
      setWorkspace(next);
      setPreview(null);
    } catch {
      setError("The action failed. The item remains unchanged.");
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy("reset");
    setError(null);
    try {
      const next = await postMvpReset();
      setWorkspace(next);
      setSourceId(next.source.id);
      setGoal(next.spec.intent.goal);
      setFocus(next.spec.intent.focus);
      setLayout(next.spec.intent.layout);
      setActiveViewId(next.spec.defaultViewId);
      setConfiguring(false);
      setManagingConnectors(false);
      setPreview(null);
    } catch {
      setError("The demo could not be reset.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Layers3 className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-semibold tracking-tight">Morphic</h1>
                <Badge variant="secondary" className="hidden sm:inline-flex">Connector-neutral MVP</Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground">Intent in. Trusted workspace out.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {bootstrap && (
              <Button
                variant={managingConnectors ? "secondary" : "outline"}
                aria-label="Manage connectors"
                onClick={() => {
                  setManagingConnectors(true);
                  setConfiguring(false);
                }}
              >
                <Plug aria-hidden="true" />
                <span className="hidden sm:inline">Connectors</span>
              </Button>
            )}
            {workspace && (
              <Button
                variant="outline"
                aria-label="Configure workspace"
                onClick={() => {
                  setManagingConnectors(false);
                  setConfiguring(true);
                }}
              >
                <WandSparkles aria-hidden="true" />
                <span className="hidden sm:inline">Configure</span>
              </Button>
            )}
            {workspace?.source.kind === "fixture" && (
              <Button
                variant="ghost"
                aria-label="Reset demo workspace"
                onClick={() => void reset()}
                disabled={busy === "reset"}
              >
                <RotateCcw className={busy === "reset" ? "animate-spin" : undefined} aria-hidden="true" />
                <span className="hidden sm:inline">Reset</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">
        {error && (
          <Alert className="mb-5 border-destructive/30" role="alert">
            <X aria-hidden="true" />
            <AlertTitle>Something needs attention</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loadState === "loading" && <LoadingState />}
        {loadState === "error" && (
          <Card className="mx-auto max-w-xl">
            <CardHeader>
              <CardTitle>Could not reach the Morphic runtime</CardTitle>
              <CardDescription>Start the local demo and retry the connection.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => void load()}>
                <RefreshCw aria-hidden="true" /> Retry
              </Button>
            </CardContent>
          </Card>
        )}

        {loadState === "ready" && bootstrap && managingConnectors && (
          <ConnectorManager
            bootstrap={bootstrap}
            busy={busy}
            onConnect={connectConnector}
            onComplete={(providerId) => void completeConnector(providerId)}
            onCancel={(providerId) => void cancelConnector(providerId)}
            onSync={(connectionId) => void syncConnector(connectionId)}
            onDisconnect={(connectionId) => void disconnectConnector(connectionId)}
            onUse={useConnector}
            authorizationLinks={authorizationLinks}
            onClose={() => setManagingConnectors(false)}
          />
        )}

        {loadState === "ready" && bootstrap && !managingConnectors && (configuring || !workspace) && (
          <SetupPanel
            bootstrap={bootstrap}
            sourceId={sourceId}
            setSourceId={setSourceId}
            goal={goal}
            setGoal={setGoal}
            focus={focus}
            setFocus={setFocus}
            layout={layout}
            setLayout={setLayout}
            generating={busy === "generate"}
            onGenerate={() => void generate()}
            onCancel={workspace ? () => setConfiguring(false) : undefined}
          />
        )}

        {loadState === "ready" && workspace && !configuring && !managingConnectors && activeView && viewModel && (
          <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_300px]">
            <WorkspaceSidebar
              workspace={workspace}
              activeViewId={activeView.id}
              onView={setActiveViewId}
              onConfigure={() => setConfiguring(true)}
            />

            <main className="min-w-0 space-y-5">
              <section>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge variant="outline"><Database aria-hidden="true" /> {workspace.source.name}</Badge>
                      <Badge variant="secondary">
                      {workspace.source.kind === "fixture" ? "Sample data" : "Composio managed connection"}
                      </Badge>
                    </div>
                    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{activeView.title}</h2>
                    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{activeView.description}</p>
                  </div>
                  <Badge variant="outline" className="h-7 w-fit">{viewModel.total} items</Badge>
                </div>

                <div className="mb-5 grid gap-3 sm:grid-cols-3">
                  <Metric icon={Activity} label="Needs attention" value={String(attentionCount)} />
                  <Metric icon={CircleGauge} label="Average confidence" value={`${averageConfidence}%`} />
                  <Metric icon={ShieldCheck} label="Registered actions" value={String(workspace.manifest.actions.length)} />
                </div>

                {viewModel.total === 0 ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                      <CheckCircle2 className="size-9 text-primary" aria-hidden="true" />
                      <div>
                        <h3 className="font-medium">This view is clear</h3>
                        <p className="text-sm text-muted-foreground">Choose another view to inspect the full source.</p>
                      </div>
                    </CardContent>
                  </Card>
                ) : (
                  <div className={activeView.layout === "board" ? "grid gap-4 xl:grid-cols-2" : "space-y-3"}>
                    {viewModel.groups.map((group) => (
                      <section key={group.key} className="min-w-0">
                        {activeView.groupBy !== "none" && (
                          <div className="mb-2 flex items-center justify-between px-1">
                            <h3 className="text-sm font-medium">{group.label}</h3>
                            <span className="text-xs text-muted-foreground">{group.records.length}</span>
                          </div>
                        )}
                        <div className="space-y-3">
                          {group.records.map((record) => (
                            <RecordCard
                              key={record.item.id}
                              record={record}
                              actions={workspace.manifest.actions
                                .filter((action) => action.target === record.item.objectType)
                                .map((action) => action.name)}
                              preview={preview?.itemId === record.item.id ? preview : null}
                              busy={busy}
                              onPreview={previewAction}
                              onExecute={executeAction}
                              onCancelPreview={() => setPreview(null)}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </section>
            </main>

            <AuditPanel workspace={workspace} />
          </div>
        )}
      </div>
    </div>
  );
}

function ConnectorManager(props: {
  bootstrap: MvpBootstrap;
  busy: string | null;
  onConnect(providerId: string): Promise<boolean>;
  onComplete(providerId: string): void;
  onCancel(providerId: string): void;
  onSync(connectionId: string): void;
  onDisconnect(connectionId: string): void;
  onUse(connectionId: string): void;
  onClose(): void;
  authorizationLinks: Record<string, string>;
}) {
  async function connect(connector: MvpConnectorCatalogItem) {
    await props.onConnect(connector.providerId);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <Badge variant="secondary" className="mb-3"><Plug aria-hidden="true" /> Connector catalog</Badge>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Connect every app through Composio.</h2>
          <p className="mt-3 text-base text-muted-foreground">
            Every real source uses the same Composio-managed sign-in and neutral Morphic contract. Each app is still authorized independently.
          </p>
        </div>
        <Button variant="ghost" onClick={props.onClose}>Close</Button>
      </div>

      <Alert>
        <ShieldCheck aria-hidden="true" />
        <AlertTitle>Controlled live connections</AlertTitle>
        <AlertDescription>
          Live connectors can read and sync records but cannot write. Composio sign-in happens on its hosted page; API keys, OAuth tokens, and private MCP headers never reach this browser.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 md:grid-cols-2">
        {props.bootstrap.connectors.map((connector) => {
          const source = connector.connectionId
            ? props.bootstrap.sources.find((candidate) => candidate.id === connector.connectionId)
            : undefined;
          const canConnect = connector.configured || connector.kind === "fixture";
          const Icon = connector.providerId.includes("gmail")
            ? Mail
            : connector.providerId.includes("hubspot")
              ? Building2
              : connector.providerId.includes("notion")
                ? FileText
                : connector.providerId.includes("linear")
                  ? Waypoints
                  : Database;

          return (
            <Card key={connector.providerId} className={connector.connected ? "border-primary/25" : undefined}>
              <form
                className="contents"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!connector.connected && connector.kind === "live") void connect(connector);
                }}
              >
              <CardHeader>
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>{connector.name}</CardTitle>
                      <Badge variant={connector.connected ? "default" : "outline"}>
                        {connector.connected
                          ? "Connected"
                          : connector.authorizing
                            ? "Finish sign-in"
                            : connector.configured
                              ? "Configured"
                              : "Setup needed"}
                      </Badge>
                    </div>
                    <CardDescription className="mt-1">{connector.description}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">
                    {connector.kind === "fixture" ? "Sample" : "Composio"}
                  </Badge>
                  <Badge variant="outline">
                    {connector.kind === "fixture" ? "No auth" : "Managed sign-in"}
                  </Badge>
                  {connector.mcpAvailable && <Badge variant="outline">Session SDK sync</Badge>}
                  <Badge variant="outline">{connector.objectTypes.length} object type{connector.objectTypes.length === 1 ? "" : "s"}</Badge>
                </div>

                {source && (
                  <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                    <p className="font-medium">{source.itemCount} records available</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {source.lastSyncedAt ? `Last synced ${new Date(source.lastSyncedAt).toLocaleString()}` : "Bundled and ready locally"}
                    </p>
                  </div>
                )}

                {connector.authorizing && (
                  <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                    <p className="font-medium">Secure sign-in started</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Finish the Composio page, return here, then confirm the connection.
                    </p>
                  </div>
                )}

                {connector.setupHint && connector.kind === "live" && (
                  <p className="text-xs leading-relaxed text-muted-foreground">{connector.setupHint}</p>
                )}
              </CardContent>
              <CardFooter className="flex flex-wrap justify-end gap-2">
                {connector.connected && connector.connectionId ? (
                  <>
                    <Button type="button" variant="secondary" onClick={() => props.onUse(connector.connectionId!)}>
                      Use source <ArrowRight aria-hidden="true" />
                    </Button>
                    {source?.supportsSync && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => props.onSync(connector.connectionId!)}
                        disabled={props.busy === `sync:${connector.connectionId}`}
                      >
                        <RefreshCw className={props.busy === `sync:${connector.connectionId}` ? "animate-spin" : undefined} aria-hidden="true" />
                        Sync
                      </Button>
                    )}
                    {source?.canDisconnect && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => props.onDisconnect(connector.connectionId!)}
                        disabled={props.busy === `disconnect:${connector.connectionId}`}
                      >
                        <Unplug aria-hidden="true" /> Remove
                      </Button>
                    )}
                  </>
                ) : connector.authorizing ? (
                  <>
                    {props.authorizationLinks[connector.providerId] && (
                      <Button asChild type="button" variant="outline">
                        <a href={props.authorizationLinks[connector.providerId]} target="_blank" rel="noreferrer">
                          Open sign-in <ExternalLink aria-hidden="true" />
                        </a>
                      </Button>
                    )}
                    <Button
                      type="button"
                      onClick={() => props.onComplete(connector.providerId)}
                      disabled={props.busy === `complete:${connector.providerId}`}
                    >
                      <CheckCircle2 aria-hidden="true" />
                      {props.busy === `complete:${connector.providerId}` ? "Checking" : "I've finished"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => props.onCancel(connector.providerId)}
                      disabled={props.busy === `cancel:${connector.providerId}`}
                    >
                      <X aria-hidden="true" /> Cancel
                    </Button>
                  </>
                ) : connector.kind === "live" ? (
                  <Button
                    type="submit"
                    disabled={!canConnect || props.busy === `connect:${connector.providerId}`}
                  >
                    {props.busy === `connect:${connector.providerId}` ? (
                      <RefreshCw className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Plug aria-hidden="true" />
                    )}
                    {props.busy === `connect:${connector.providerId}` ? "Connecting" : `Add ${connector.name}`}
                  </Button>
                ) : null}
              </CardFooter>
              </form>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function SetupPanel(props: {
  bootstrap: MvpBootstrap;
  sourceId: string;
  setSourceId(value: string): void;
  goal: string;
  setGoal(value: string): void;
  focus: MvpFocus;
  setFocus(value: MvpFocus): void;
  layout: MvpLayout;
  setLayout(value: MvpLayout): void;
  generating: boolean;
  onGenerate(): void;
  onCancel?: () => void;
}) {
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 max-w-3xl">
        <Badge variant="secondary" className="mb-3"><Sparkles aria-hidden="true" /> Build a workspace</Badge>
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Shape the interface around the decision.</h2>
        <p className="mt-3 text-base text-muted-foreground">
          Pick any connected source, tell Morphic what matters, and generate the same trusted workspace through its neutral contract.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>1. Choose a connected source</CardTitle>
            <CardDescription>Fixtures and live vendors share one bounded workspace contract.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {props.bootstrap.sources.map((source) => {
              const selected = props.sourceId === source.id;
              return (
                <Button
                  key={source.id}
                  variant="outline"
                  aria-pressed={selected}
                  className={`h-auto min-h-32 items-start justify-start whitespace-normal p-4 text-left ${selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : ""}`}
                  onClick={() => props.setSourceId(source.id)}
                >
                  <span className="flex w-full flex-col gap-2">
                    <span className="flex items-center justify-between gap-2 font-medium">
                      {source.name}
                      {selected && <CheckCircle2 className="text-primary" aria-hidden="true" />}
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">{source.description}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {source.itemCount} {source.kind === "fixture" ? "sample" : "live"} records · {source.objectTypes.join(", ")}
                    </span>
                  </span>
                </Button>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:row-span-2">
          <CardHeader>
            <CardTitle>3. Choose the output</CardTitle>
            <CardDescription>The compiler turns these choices into a validated AppSpec.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ChoiceGroup
              label="Primary focus"
              value={props.focus}
              options={[
                ["attention", "Attention"],
                ["deadline", "Deadlines"],
                ["status", "Status"],
              ]}
              onChange={(value) => props.setFocus(value as MvpFocus)}
            />
            <ChoiceGroup
              label="Layout"
              value={props.layout}
              options={[["board", "Board"], ["list", "List"]]}
              onChange={(value) => props.setLayout(value as MvpLayout)}
            />
            <Alert>
              <ShieldCheck aria-hidden="true" />
              <AlertTitle>Bounded and auditable</AlertTitle>
              <AlertDescription>Only manifest-declared views can run. Live connectors remain read-only in this phase.</AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter className="flex gap-2">
            {props.onCancel && <Button variant="ghost" onClick={props.onCancel}>Cancel</Button>}
            <Button className="ml-auto" onClick={props.onGenerate} disabled={props.generating || props.goal.trim().length < 3}>
              {props.generating ? <RefreshCw className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {props.generating ? "Generating" : "Generate workspace"}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Define the operating goal</CardTitle>
            <CardDescription>Use the language the user would naturally give an operator.</CardDescription>
          </CardHeader>
          <CardContent>
            <label className="mb-2 block text-sm font-medium" htmlFor="workspace-goal">What should this workspace help you decide?</label>
            <Input
              id="workspace-goal"
              value={props.goal}
              onChange={(event) => props.setGoal(event.target.value)}
              placeholder="Show the work that needs attention today"
              className="h-10"
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ChoiceGroup(props: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange(value: string): void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{props.label}</p>
      <div className="flex flex-wrap gap-2">
        {props.options.map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={props.value === value ? "default" : "outline"}
            aria-pressed={props.value === value}
            onClick={() => props.onChange(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function WorkspaceSidebar(props: {
  workspace: MvpWorkspace;
  activeViewId: string;
  onView(id: string): void;
  onConfigure(): void;
}) {
  return (
    <aside className="space-y-4 lg:sticky lg:top-24">
      <Card>
        <CardHeader>
          <Badge variant="secondary" className="mb-2 w-fit">AppSpec v{props.workspace.spec.schemaVersion}</Badge>
          <CardTitle>{props.workspace.spec.title}</CardTitle>
          <CardDescription>{props.workspace.spec.summary}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {props.workspace.spec.views.map((view) => (
            <Button
              key={view.id}
              variant={props.activeViewId === view.id ? "secondary" : "ghost"}
              className="w-full justify-start"
              onClick={() => props.onView(view.id)}
            >
              <ListFilter aria-hidden="true" /> {view.title}
            </Button>
          ))}
        </CardContent>
        <CardFooter>
          <Button variant="ghost" className="w-full" onClick={props.onConfigure}>
            Refine workspace <ArrowRight aria-hidden="true" />
          </Button>
        </CardFooter>
      </Card>
      <Alert>
        <ShieldCheck aria-hidden="true" />
        <AlertTitle>Contract boundary active</AlertTitle>
        <AlertDescription>The core sees only manifest capabilities and neutral records.</AlertDescription>
      </Alert>
    </aside>
  );
}

function Metric(props: { icon: typeof Activity; label: string; value: string }) {
  const Icon = props.icon;
  return (
    <Card size="sm">
      <CardContent className="flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{props.label}</p>
          <p className="text-lg font-semibold">{props.value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function RecordCard(props: {
  record: MvpRecord;
  actions: string[];
  preview: MvpActionPreview | null;
  busy: string | null;
  onPreview(itemId: string, actionName: string): void;
  onExecute(): void;
  onCancelPreview(): void;
}) {
  const { record } = props;
  const due = record.item.dueDate ? formatDate(record.item.dueDate) : null;
  return (
    <Card className={record.judgment.attention ? "border-primary/20" : ""}>
      <CardHeader>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Badge variant={record.judgment.attention ? "default" : "secondary"}>{humanize(record.judgment.label)}</Badge>
          <Badge variant="outline">{Math.round(record.judgment.confidence * 100)}% confidence</Badge>
          {record.item.status && record.item.status !== record.judgment.label && (
            <Badge variant="outline">{humanize(record.item.status)}</Badge>
          )}
        </div>
        <CardTitle>{record.item.title}</CardTitle>
        <CardDescription>{record.judgment.summary}</CardDescription>
        {due && (
          <CardAction>
            <Badge variant="outline"><Clock3 aria-hidden="true" /> {due}</Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Evidence: </span>{record.judgment.evidence}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>Owner: {record.item.parties[0]?.name ?? "Unassigned"}</span>
          <span>Type: {humanize(record.item.objectType)}</span>
        </div>
        {props.preview && (
          <Alert className="border-primary/30 bg-primary/5">
            <ShieldCheck aria-hidden="true" />
            <AlertTitle>Preview: {props.preview.actionLabel}</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>{props.preview.summary}</p>
              <p className="text-xs">
                {humanize(props.preview.before.status ?? "no status")} → {humanize(props.preview.after.status ?? "no status")} · {humanize(props.preview.before.label)} → {humanize(props.preview.after.label)}
              </p>
              <div className="flex gap-2 pt-1">
                <Button size="sm" onClick={props.onExecute} disabled={props.busy === `execute:${record.item.id}`}>
                  {props.busy === `execute:${record.item.id}` && <RefreshCw className="animate-spin" aria-hidden="true" />}
                  Confirm action
                </Button>
                <Button size="sm" variant="ghost" onClick={props.onCancelPreview}>Cancel</Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
      {!props.preview && record.judgment.attention && props.actions.length > 0 && (
        <CardFooter className="flex flex-wrap gap-2">
          {orderedActions(props.actions, record.judgment.recommendedAction).map((action) => (
            <Button
              key={action}
              size="sm"
              variant={action === record.judgment.recommendedAction ? "default" : "outline"}
              onClick={() => props.onPreview(record.item.id, action)}
              disabled={props.busy === `preview:${record.item.id}`}
            >
              {humanize(action)}
            </Button>
          ))}
        </CardFooter>
      )}
    </Card>
  );
}

function AuditPanel({ workspace }: { workspace: MvpWorkspace }) {
  return (
    <aside className="space-y-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-24" aria-label="Audit history">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Activity aria-hidden="true" /> Audit history</CardTitle>
          <CardDescription>Every confirmed mock write is recorded here.</CardDescription>
        </CardHeader>
        <CardContent>
          {workspace.audit.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Preview and confirm an action to create the first audit event.</div>
          ) : (
            <div className="space-y-4">
              {workspace.audit.map((event) => (
                <div key={event.id} className="border-l-2 border-primary/30 pl-3">
                  <p className="text-sm font-medium">{humanize(event.actionName)}</p>
                  <p className="text-xs text-muted-foreground">{event.itemTitle}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatTime(event.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}

function LoadingState() {
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Skeleton className="h-72 rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="h-52 rounded-xl" />
      </div>
    </div>
  );
}

function orderedActions(actions: string[], recommended: string | null): string[] {
  if (!recommended || !actions.includes(recommended)) return actions;
  return [recommended, ...actions.filter((action) => action !== recommended)];
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
