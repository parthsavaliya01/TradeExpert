// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Connecting providers and choosing the model: the first-run setup, and the settings dialog. Keys are
 * sent once to this computer's server, which stores them as the terminal does (credentials.json,
 * readable only by you); they are never shown again.
 */
import { type ReactElement, useCallback, useEffect, useMemo, useState } from "react";
import type { ProviderInfo, StatusInfo } from "../../../src/web/protocol.js";
import { api } from "../api.js";
import { Icon, Spinner } from "./Icons.js";
import { Dialog } from "./Markdown.js";

const KEY_PAGES: Record<string, string> = {
  tauric: "https://tauric.ai/settings/api-keys",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  google: "https://aistudio.google.com/apikey",
  deepseek: "https://platform.deepseek.com/api_keys",
  openrouter: "https://openrouter.ai/settings/keys",
};

const REASONING_LABELS: Record<string, string> = {
  "provider-default": "Provider default",
  none: "None",
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

function ExternalLink({ href, children }: { href: string; children: string }): ReactElement {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** Connect one provider: its key, its server, or (ChatGPT) how to sign in from a terminal. */
export function ConnectForm({
  provider,
  onSaved,
}: {
  provider: ProviderInfo;
  onSaved(status: StatusInfo): void;
}): ReactElement {
  const [key, setKey] = useState("");
  const [baseURL, setBaseURL] = useState("http://localhost:11434/v1");
  const [model, setModel] = useState("");
  const [contextSize, setContextSize] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const save = async () => {
    setBusy(true);
    setError(undefined);
    try {
      onSaved(
        provider.connect === "server"
          ? await api.saveServer(
              baseURL.trim(),
              model.trim(),
              key,
              contextSize.trim() ? Number(contextSize.replace(/[\s,_]/g, "")) : undefined,
            )
          : await api.saveKey(provider.id, key),
      );
      setKey("");
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (provider.connect === "signin")
    return (
      <div className="connect">
        <p>
          A ChatGPT plan signs in from a terminal. Run this, follow the address it prints, then come back and
          press Refresh:
        </p>
        <pre>
          <code>tradingagents login chatgpt</code>
        </pre>
        <button type="button" className="ghost" onClick={async () => onSaved(await api.status())}>
          Refresh
        </button>
      </div>
    );

  return (
    <form
      className="connect"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {provider.connect === "server" ? (
        <>
          <label>
            Server address
            <input
              value={baseURL}
              onChange={(event) => setBaseURL(event.target.value)}
              placeholder="https://your-server/v1"
            />
          </label>
          <label>
            Model (as the server names it)
            <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="qwen3:32b" />
          </label>
          <label>
            Context window in tokens (optional: from the model's card, such as 131072)
            <input
              inputMode="numeric"
              value={contextSize}
              onChange={(event) => setContextSize(event.target.value)}
              placeholder="Leave empty to use what the server reports"
            />
          </label>
          <label>
            Key (only if the server needs one)
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(event) => setKey(event.target.value)}
            />
          </label>
        </>
      ) : (
        <label>
          {provider.label} API key
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="Paste your key"
          />
          {KEY_PAGES[provider.id] && (
            <span className="muted small">
              Get one at{" "}
              <ExternalLink href={KEY_PAGES[provider.id] as string}>
                {new URL(KEY_PAGES[provider.id] as string).host}
              </ExternalLink>
              {provider.id === "tauric" && (
                <>
                  {" "}
                  (new here? <ExternalLink href="https://tauric.ai/signup">sign up</ExternalLink>)
                </>
              )}
            </span>
          )}
        </label>
      )}
      {error && <div className="callout error small">{error}</div>}
      <button
        type="submit"
        className="primary"
        disabled={busy || (provider.connect === "server" ? !baseURL.trim() || !model.trim() : !key.trim())}
      >
        {busy ? <Spinner /> : <Icon name="key" />} Save
      </button>
      <p className="muted small">
        Stored on this computer only, readable only by you. Sent only to {provider.label}.
      </p>
    </form>
  );
}

/** The first run: where answers come from, its key, and (for another provider) a Tauric key for data. */
export function SetupScreen({
  status,
  onStatus,
}: {
  status: StatusInfo;
  onStatus(status: StatusInfo): void;
}): ReactElement {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [chosen, setChosen] = useState<string>("tauric");
  useEffect(() => {
    void api.providers().then(setProviders);
  }, []);
  const provider = providers.find((each) => each.id === chosen);
  return (
    <div className="setup">
      <div className="setup-card">
        <img className="setup-logo logo-for-dark" src="/logo-dark.svg" alt="Tauric Research" />
        <img className="setup-logo logo-for-light" src="/logo-light.svg" alt="Tauric Research" />
        <h1>Welcome to TradingAgents</h1>
        <p className="lead">
          An AI research team for markets: ask a question, and specialist agents read prices, filings, news
          and economic data, run the numbers and answer with every figure sourced.
        </p>
        {status.reason && status.problems.length > 0 && (
          <div className="callout warn small">{status.problems.join(" ")}</div>
        )}
        <h2>
          <span className="step-n">1</span> Choose where answers come from
        </h2>
        <div className="provider-grid">
          {providers.map((each) => (
            <button
              key={each.id}
              type="button"
              className={`provider ${chosen === each.id ? "on" : ""}`}
              onClick={() => setChosen(each.id)}
            >
              <span className="provider-name">
                {each.label}
                {each.id === "tauric" && <span className="badge accent">Recommended</span>}
                {each.connected && <span className="badge ok">Connected</span>}
              </span>
              <span className="muted small">{each.note.replace(/\s*\(recommended\)$/, "")}</span>
            </button>
          ))}
        </div>
        {provider && (
          <>
            <h2>
              <span className="step-n">2</span> Connect {provider.label.replace(/^Your /, "your ")}
            </h2>
            <ConnectForm provider={provider} onSaved={onStatus} />
          </>
        )}
        <p className="muted small">
          Without a Tauric API key, prices come from Yahoo Finance and filings, statements and news are not
          available. You can add one later in Settings.
        </p>
      </div>
    </div>
  );
}

/** Settings: the model and reasoning, the providers, market data and sync. */
export function SettingsDialog({
  status,
  onStatus,
  onClose,
}: {
  status: StatusInfo;
  onStatus(status: StatusInfo): void;
  onClose(): void;
}): ReactElement {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [connecting, setConnecting] = useState<string | undefined>();
  const [provider, setProvider] = useState(status.model?.provider ?? "");
  const [model, setModel] = useState(status.model?.id ?? "");
  const [reasoning, setReasoning] = useState(status.model?.reasoning ?? "provider-default");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | undefined>();
  const refresh = useCallback(() => api.providers().then(setProviders), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const connected = providers.filter((each) => each.connected);
  const current = providers.find((each) => each.id === provider);
  const option = current?.models.find((each) => each.id === model);
  const levels = useMemo(() => ["provider-default", ...(option?.reasoning ?? [])], [option]);

  const saved = (next: StatusInfo) => {
    onStatus(next);
    setConnecting(undefined);
    void refresh();
    setMessage({ ok: true, text: "Saved." });
  };
  const saveModel = async () => {
    setSaving(true);
    setMessage(undefined);
    try {
      const next = await api.saveModel(
        provider,
        model,
        provider === "openai-compatible" ? undefined : reasoning,
      );
      onStatus(next);
      setMessage({ ok: true, text: `Now using ${next.model?.label ?? model}, from the next question.` });
    } catch (problem) {
      setMessage({ ok: false, text: (problem as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog label="Settings" onClose={onClose}>
      <header className="dialog-head">
        <h2>
          <Icon name="settings" /> Settings
        </h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
      </header>

      <section className="dialog-section">
        <h3>Model</h3>
        <p className="muted small">
          Which model answers, and how hard it reasons. Applies from the next question.
        </p>
        <div className="grid-3">
          <label>
            Provider
            <select
              value={provider}
              onChange={(event) => {
                const next = providers.find((each) => each.id === event.target.value);
                setProvider(event.target.value);
                setModel(next?.default ?? next?.models[0]?.id ?? "");
                setReasoning("provider-default");
              }}
            >
              {!connected.some((each) => each.id === provider) && (
                <option value={provider}>{provider || "Choose"}</option>
              )}
              {connected.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.label}
                </option>
              ))}
            </select>
          </label>
          {current?.models.length ? (
            <label>
              Model
              <select value={model} onChange={(event) => setModel(event.target.value)}>
                {current.models.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.name}
                    {each.role === "default" ? " (default)" : each.role === "fast" ? " (fast)" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Model
              <input value={model} onChange={(event) => setModel(event.target.value)} />
            </label>
          )}
          <label>
            Reasoning
            <select
              value={reasoning}
              disabled={provider === "openai-compatible"}
              onChange={(event) => setReasoning(event.target.value)}
            >
              {levels.map((level) => (
                <option key={level} value={level}>
                  {REASONING_LABELS[level] ?? level}
                </option>
              ))}
            </select>
          </label>
        </div>
        {option?.cost && (
          <p className="muted small">
            About ${option.cost.input} per million tokens in and ${option.cost.output} out
            {option.context ? `, ${Math.round(option.context / 1000)}k context` : ""}.
          </p>
        )}
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={!provider || !model || saving}
            onClick={saveModel}
          >
            {saving ? <Spinner /> : <Icon name="check" />} Use this model
          </button>
          {message && <span className={message.ok ? "ok-text" : "error-text"}>{message.text}</span>}
        </div>
      </section>

      <section className="dialog-section">
        <h3>Providers</h3>
        <ul className="provider-list">
          {providers.map((each) => (
            <li key={each.id}>
              <div className="provider-row">
                <div>
                  <strong>{each.label}</strong> <span className="muted small">{each.note}</span>
                </div>
                {each.connected ? <span className="badge ok">Connected</span> : null}
                <button
                  type="button"
                  className="ghost small"
                  onClick={() => setConnecting(connecting === each.id ? undefined : each.id)}
                >
                  {each.connected ? "Replace key" : "Connect"}
                </button>
              </div>
              {connecting === each.id && <ConnectForm provider={each} onSaved={saved} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="dialog-section">
        <h3>Market data and sync</h3>
        <div className="provider-row">
          <div>
            <strong>Market data</strong>{" "}
            <span className="muted small">
              {status.data === "tauric"
                ? "Full: prices, statements, filings, news, macro series (Tauric)"
                : "Limited: prices from Yahoo Finance and odds from Polymarket. Add a Tauric API key for the rest."}
            </span>
          </div>
          <span className={`badge ${status.data === "tauric" ? "ok" : "warn"}`}>
            {status.data === "tauric" ? "Full" : "Limited"}
          </span>
        </div>
        <label className="switch-row">
          <input
            type="checkbox"
            checked={status.sync}
            disabled={status.data !== "tauric"}
            onChange={async (event) => {
              try {
                onStatus(await api.saveSync(event.target.checked));
              } catch (problem) {
                setMessage({ ok: false, text: (problem as Error).message });
              }
            }}
          />
          <span>
            <strong>Sync sessions to my Tauric account</strong>
            <span className="muted small">
              {" "}
              Copies questions and answers so they can be opened on another computer.
            </span>
          </span>
        </label>
      </section>
      <footer className="dialog-foot muted small">
        {status.title} {status.version} · settings are saved in ~/.tauric/tradingagents, shared with the
        terminal app
      </footer>
    </Dialog>
  );
}
