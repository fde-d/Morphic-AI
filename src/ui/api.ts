import {
  MvpActionPreview,
  MvpBootstrap,
  MvpConnectResponse,
  MvpWorkspace,
  type MvpFocus,
  type MvpLayout,
} from "../mvp/types.js";

export class ApiError extends Error {
  constructor(readonly status: number, message = `API error ${status}`) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getPushKey(): Promise<string | null> {
  const res = await fetch("/api/push/key");
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { key: string | null };
  return body.key;
}

export async function postPushSubscription(subscription: unknown): Promise<void> {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription),
  });
  if (!res.ok) throw new ApiError(res.status);
}

export async function getMvpBootstrap(): Promise<MvpBootstrap> {
  const res = await fetch("/api/mvp/bootstrap");
  if (!res.ok) throw new ApiError(res.status);
  return MvpBootstrap.parse(await res.json());
}

export async function postMvpConnectorConnect(providerId: string): Promise<MvpConnectResponse> {
  const value = await postConnectorMutation("connect", { providerId });
  return MvpConnectResponse.parse(value);
}

export async function postMvpConnectorComplete(providerId: string): Promise<MvpBootstrap> {
  return MvpBootstrap.parse(await postConnectorMutation("complete", { providerId }));
}

export async function postMvpConnectorCancel(providerId: string): Promise<MvpBootstrap> {
  return MvpBootstrap.parse(await postConnectorMutation("cancel", { providerId }));
}

export async function postMvpConnectorSync(connectionId: string): Promise<MvpBootstrap> {
  return MvpBootstrap.parse(await postConnectorMutation("sync", { connectionId }));
}

export async function postMvpConnectorDisconnect(connectionId: string): Promise<MvpBootstrap> {
  return MvpBootstrap.parse(await postConnectorMutation("disconnect", { connectionId }));
}

export async function postMvpGenerate(input: {
  sourceId: string;
  goal: string;
  focus: MvpFocus;
  layout: MvpLayout;
}): Promise<MvpWorkspace> {
  const res = await fetch("/api/mvp/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sourceId: input.sourceId,
      intent: { goal: input.goal, focus: input.focus, layout: input.layout },
    }),
  });
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { workspace: unknown };
  return MvpWorkspace.parse(body.workspace);
}

export async function postMvpActionPreview(
  itemId: string,
  actionName: string,
): Promise<MvpActionPreview> {
  const res = await fetch("/api/mvp/action/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ itemId, actionName }),
  });
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { preview: unknown };
  return MvpActionPreview.parse(body.preview);
}

export async function postMvpActionExecute(
  itemId: string,
  actionName: string,
): Promise<MvpWorkspace> {
  const res = await fetch("/api/mvp/action/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ itemId, actionName }),
  });
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { workspace: unknown };
  return MvpWorkspace.parse(body.workspace);
}

export async function postMvpReset(): Promise<MvpWorkspace> {
  const res = await fetch("/api/mvp/reset", { method: "POST" });
  if (!res.ok) throw new ApiError(res.status);
  const body = (await res.json()) as { workspace: unknown };
  return MvpWorkspace.parse(body.workspace);
}

async function postConnectorMutation(
  action: "connect" | "complete" | "cancel" | "sync" | "disconnect",
  body: unknown,
): Promise<unknown> {
  const res = await fetch(`/api/mvp/connectors/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `Connector ${action} failed`;
    try {
      const payload = (await res.json()) as { message?: unknown };
      if (typeof payload.message === "string" && payload.message) message = payload.message;
    } catch {
      // Keep the safe generic message when the response is not JSON.
    }
    throw new ApiError(res.status, message);
  }
  return res.json();
}
