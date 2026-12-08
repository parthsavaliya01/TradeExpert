// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** The server's JSON API and the live stream of a session's events. */
import type { CatalogInfo, Outgoing, ProviderInfo, SessionInfo, StatusInfo } from "../../src/web/protocol.js";

export type Mode = "auto" | "plan";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    credentials: "same-origin",
  });
  const value = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(value.error ?? `The server answered ${response.status}.`);
  return value as T;
}

export const api = {
  status: () => call<StatusInfo>("GET", "/api/status"),
  catalog: () => call<CatalogInfo>("GET", "/api/catalog"),
  providers: () => call<ProviderInfo[]>("GET", "/api/providers"),
  sessions: () => call<SessionInfo[]>("GET", "/api/sessions"),
  newSession: () => call<{ id: string }>("POST", "/api/sessions"),
  ask: (id: string, question: string, mode: Mode) =>
    call<{ ok: true }>("POST", `/api/sessions/${encodeURIComponent(id)}/ask`, { question, mode }),
  stop: (id: string) =>
    call<{ stopped: boolean }>("POST", `/api/sessions/${encodeURIComponent(id)}/stop`, {}),
  deleteSession: (id: string) => call<{ ok: true }>("DELETE", `/api/sessions/${encodeURIComponent(id)}`),
  saveKey: (name: string, key: string) => call<StatusInfo>("POST", "/api/settings/key", { name, key }),
  saveModel: (provider: string, model: string, reasoning?: string) =>
    call<StatusInfo>("POST", "/api/settings/model", { provider, model, ...(reasoning ? { reasoning } : {}) }),
  saveServer: (baseURL: string, model: string, key: string, contextWindow?: number) =>
    call<StatusInfo>("POST", "/api/settings/server", {
      baseURL,
      model,
      key,
      ...(contextWindow !== undefined ? { contextWindow } : {}),
    }),
  saveSync: (on: boolean) => call<StatusInfo>("POST", "/api/settings/sync", { on }),
  exportUrl: (id: string, kind: "md" | "pdf") => `/api/sessions/${encodeURIComponent(id)}/export.${kind}`,
};

/**
 * Follow session `id`: each message as it comes, from the first event after `after`. The browser
 * reconnects by itself when the connection drops; `onError` is told when the stream cannot be opened.
 */
export function follow(
  id: string,
  after: () => number,
  onMessage: (message: Outgoing) => void,
  onError: (problem: string) => void,
): () => void {
  let source: EventSource | undefined;
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const url = (from: number) => `/api/sessions/${encodeURIComponent(id)}/events?after=${from}`;
  const open = () => {
    source = new EventSource(url(after()));
    source.onmessage = (event) => onMessage(JSON.parse(event.data as string) as Outgoing);
    source.onerror = () => {
      // Reopened from the last event seen, so nothing is shown twice.
      source?.close();
      if (closed) return;
      // An EventSource cannot read why it failed: ask once, and stop on a refusal (a session open elsewhere).
      const probe = new AbortController();
      fetch(url(Number.MAX_SAFE_INTEGER), { signal: probe.signal })
        .then(async (response) => {
          if (response.ok) {
            probe.abort();
            onError("Connection lost. Reconnecting…");
            if (!closed) retry = setTimeout(open, 1500);
            return;
          }
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          onError(body.error ?? `The server answered ${response.status}.`);
        })
        .catch(() => {
          onError("The app's server is not reachable. Is `tradingagents web` still running?");
          if (!closed) retry = setTimeout(open, 3000);
        });
    };
  };
  open();
  return () => {
    closed = true;
    if (retry) clearTimeout(retry);
    source?.close();
  };
}
