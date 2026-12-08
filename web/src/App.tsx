// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The app: the sessions on the left; the open session in the middle (its questions, research and
 * answers, live); the input at the bottom. The open session is in the address (#/s/<id>), so a reload
 * or the Back button returns to it, and a question keeps running on the server while the page is away.
 */
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import type { CatalogInfo, SessionInfo, StatusInfo } from "../../src/web/protocol.js";
import { api, follow, type Mode } from "./api.js";
import { CatalogDialog } from "./components/Catalog.js";
import { Composer, type ComposerHandle, PlanBar, QuestionsForm } from "./components/Composer.js";
import { Icon, Spinner } from "./components/Icons.js";
import { SettingsDialog, SetupScreen } from "./components/Settings.js";
import { Sidebar } from "./components/Sidebar.js";
import { RUN_PLAN, TurnView } from "./components/TurnView.js";
import { Welcome } from "./components/Welcome.js";
import { duration } from "./format.js";
import { emptyTranscript, pendingQuestions, planReady, reduce, type Transcript } from "./transcript.js";

type Theme = "dark" | "light";
type Toast = { id: number; level: "info" | "error"; text: string };

function sessionFromHash(): string | undefined {
  const match = /^#\/s\/([\w-]+)$/.exec(window.location.hash);
  return match?.[1];
}

function initialTheme(): Theme {
  const saved = localStorage.getItem("tradingagents-theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function App(): ReactElement {
  const [status, setStatus] = useState<StatusInfo | undefined>();
  const [fatal, setFatal] = useState<string | undefined>();
  const [catalog, setCatalog] = useState<CatalogInfo | undefined>();
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [current, setCurrent] = useState<string | undefined>(sessionFromHash);
  const [transcript, setTranscript] = useState<Transcript>(emptyTranscript);
  const [mode, setMode] = useState<Mode>("auto");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [dialog, setDialog] = useState<"settings" | "catalog" | undefined>();
  const [sidebar, setSidebar] = useState(false);
  const [connection, setConnection] = useState<string | undefined>();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [sending, setSending] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const seq = useRef(-1);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [behind, setBehind] = useState(false);

  const toast = useCallback((text: string, level: Toast["level"] = "error") => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list, { id, level, text }]);
    setTimeout(() => setToasts((list) => list.filter((each) => each.id !== id)), 6000);
  }, []);

  const refreshSessions = useCallback(() => {
    api.sessions().then(setSessions, () => {});
  }, []);

  // The app's state at start: what runs, the agents and skills, the sessions.
  useEffect(() => {
    api.status().then(setStatus, (error: Error) => setFatal(error.message));
    api.catalog().then(setCatalog, () => {});
    refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("tradingagents-theme", theme);
  }, [theme]);

  // The address names the open session; Back and Forward move between sessions.
  useEffect(() => {
    const onHash = () => setCurrent(sessionFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Follow the open session: everything it has shown, then each event as it comes.
  useEffect(() => {
    setTranscript(emptyTranscript);
    seq.current = -1;
    setConnection(undefined);
    pinned.current = true;
    if (!current) return;
    return follow(
      current,
      () => seq.current,
      (message) => {
        setConnection(undefined);
        // A session named just now shows its new title in the list too.
        if (message.kind === "title") refreshSessions();
        setTranscript((state) => {
          const next = reduce(state, message);
          seq.current = next.seq;
          return next;
        });
      },
      setConnection,
    );
  }, [current, refreshSessions]);

  // A session opened goes on in the mode its last question was asked in.
  const modeFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!current || modeFor.current === current || transcript.seq < 0) return;
    modeFor.current = current;
    const last = transcript.turns.at(-1);
    if (last) setMode(last.question === RUN_PLAN ? "auto" : last.mode);
  }, [current, transcript]);

  // A question that ended changes the sessions' order and titles.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !transcript.running) refreshSessions();
    wasRunning.current = transcript.running;
  }, [transcript.running, refreshSessions]);

  // Stay at the bottom while an answer streams, unless the reader scrolled up.
  // The welcome page (no turns yet) starts at the top instead.
  useEffect(() => {
    const element = scroller.current;
    if (element && pinned.current && transcript.turns.length > 0) element.scrollTop = element.scrollHeight;
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll back up whenever the open session changes
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [current]);
  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
    setBehind(!pinned.current);
  };
  const toLatest = () => {
    const element = scroller.current;
    if (!element) return;
    pinned.current = true;
    setBehind(false);
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  };

  // While a question runs, the time it has taken so far, each second.
  const runningTurn = transcript.running ? transcript.turns.at(-1) : undefined;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!transcript.running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [transcript.running]);
  const elapsed = runningTurn ? Math.max(0, now - Date.parse(runningTurn.started)) : undefined;

  // The tab's title says what is happening, so research can run in a background tab: an answer that
  // arrives while the page is hidden is announced there until the page is looked at again.
  const [unseen, setUnseen] = useState(false);
  const titleRunning = useRef(false);
  useEffect(() => {
    if (titleRunning.current && !transcript.running && document.hidden) setUnseen(true);
    titleRunning.current = transcript.running;
  }, [transcript.running]);
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) setUnseen(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  useEffect(() => {
    document.title = transcript.running
      ? "Researching… · TradingAgents"
      : unseen
        ? "✓ Answer ready · TradingAgents"
        : "TradingAgents";
  }, [transcript.running, unseen]);

  const open = (id: string | undefined) => {
    window.location.hash = id ? `#/s/${id}` : "";
    setCurrent(id);
    setSidebar(false);
  };

  /** Ask `question` in the open session (a new one when none is open); false when it could not be sent. */
  const ask = async (question: string, askMode: Mode = mode): Promise<boolean> => {
    if (sending) return false;
    setSending(true);
    pinned.current = true;
    setBehind(false);
    try {
      let id = current;
      if (!id) {
        id = (await api.newSession()).id;
        open(id);
      }
      await api.ask(id, question, askMode);
      refreshSessions();
      return true;
    } catch (error) {
      toast((error as Error).message);
      return false;
    } finally {
      setSending(false);
    }
  };

  const stop = useCallback(() => {
    if (current) api.stop(current).catch((error: Error) => toast(error.message));
  }, [current, toast]);

  // Keys: Esc stops a running question, as in the terminal; "/" goes to the question box; Ctrl+K (Cmd+K)
  // starts new research.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (dialog) return;
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.closest("input, textarea, select, [contenteditable]"));
      if (event.key === "Escape" && transcript.running) stop();
      else if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        composer.current?.focus();
      } else if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault();
        window.location.hash = "";
        setCurrent(undefined);
        setSidebar(false);
        requestAnimationFrame(() => composer.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, transcript.running, stop]);

  const remove = async (id: string) => {
    try {
      await api.deleteSession(id);
      if (id === current) open(undefined);
      refreshSessions();
      toast("Session deleted.", "info");
    } catch (error) {
      toast((error as Error).message);
    }
  };

  if (fatal)
    return (
      <div className="setup">
        <div className="setup-card">
          <h1>TradingAgents</h1>
          <div className="callout error">{fatal}</div>
        </div>
      </div>
    );
  if (!status)
    return (
      <div className="loading">
        <Spinner /> Starting TradingAgents…
      </div>
    );
  if (!status.ready) return <SetupScreen status={status} onStatus={setStatus} />;

  const question = transcript.turns[0]?.question;
  const title =
    transcript.title ?? sessions.find((each) => each.id === current)?.title ?? question ?? "New research";
  const questions = pendingQuestions(transcript);
  const ready = planReady(transcript);
  const lastAnswered = [...transcript.turns]
    .reverse()
    .find((turn) => turn.status === "completed" && turn.answer);

  return (
    <div className="app">
      <Sidebar
        sessions={sessions}
        current={current}
        open={sidebar}
        theme={theme}
        onNew={() => open(undefined)}
        onOpen={open}
        onDelete={remove}
        onSettings={() => setDialog("settings")}
        onCatalog={() => setDialog("catalog")}
        onTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onClose={() => setSidebar(false)}
      />
      <main className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu"
            onClick={() => setSidebar(true)}
            aria-label="Sessions"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-title" title={question ?? title}>
            {current ? title : "New research"}
          </div>
          <div className="topbar-right">
            {transcript.running && (
              <span className="badge live" title="Esc stops it">
                <span className="pulse" /> Researching
                {elapsed !== undefined && elapsed >= 1000 && (
                  <span className="elapsed">{duration(elapsed)}</span>
                )}
              </span>
            )}
            <button
              type="button"
              className="chip-button"
              onClick={() => setDialog("settings")}
              title="Change the model"
            >
              <Icon name="brain" />
              <span className="chip-label">
                {status.model?.label ?? "No model"}
                {status.model?.reasoning && status.model.reasoning !== "provider-default" && (
                  <span className="muted"> · {status.model.reasoning}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className={`chip-button ${status.data === "tauric" ? "" : "warn"}`}
              onClick={() => setDialog("settings")}
              title={
                status.data === "tauric"
                  ? "Full market data from Tauric"
                  : "Limited data: add a Tauric API key"
              }
            >
              <Icon name="database" />
              <span className="chip-label">{status.data === "tauric" ? "Full data" : "Limited data"}</span>
            </button>
            {current && transcript.turns.length > 0 && (
              <a
                className="chip-button"
                href={api.exportUrl(current, "md")}
                download
                title="Save the conversation as Markdown"
              >
                <Icon name="download" /> Export
              </a>
            )}
          </div>
        </header>

        <div className="scroll" ref={scroller} onScroll={onScroll}>
          <div className="thread">
            {transcript.notices.map((notice) => (
              <div key={notice.text} className={`callout ${notice.level}`}>
                <Icon name="alert" /> {notice.text}
              </div>
            ))}
            {connection && (
              <div className="callout warn">
                <Icon name="alert" /> {connection}
              </div>
            )}
            {!current || (transcript.turns.length === 0 && !transcript.running) ? (
              current && transcript.seq < 0 && !connection ? (
                <div className="loading inline">
                  <Spinner /> Opening the session…
                </div>
              ) : (
                <Welcome
                  status={status}
                  onPick={(prompt) => composer.current?.fill(prompt)}
                  onSettings={() => setDialog("settings")}
                />
              )
            ) : (
              transcript.turns.map((turn, index) => (
                <TurnView
                  key={turn.id}
                  turn={turn}
                  last={turn === lastAnswered}
                  pdfUrl={current ? api.exportUrl(current, "pdf") : undefined}
                  {...(index === transcript.turns.length - 1 &&
                  !transcript.running &&
                  (turn.status === "failed" || turn.status === "cancelled")
                    ? { onRetry: () => void ask(turn.question, turn.mode) }
                    : {})}
                />
              ))
            )}
            {questions && (
              <QuestionsForm key={transcript.seq} questions={questions} onAnswer={(reply) => ask(reply)} />
            )}
            {ready && (
              <PlanBar
                onRun={() => {
                  setMode("auto");
                  void ask(RUN_PLAN, "auto");
                }}
                onChange={() => {
                  setMode("plan");
                  composer.current?.fill("");
                }}
              />
            )}
          </div>
        </div>
        {behind && transcript.turns.length > 0 && (
          <button type="button" className="to-latest" onClick={toLatest}>
            <Icon name="down" /> {transcript.running ? "Follow the research" : "Jump to latest"}
          </button>
        )}

        <Composer
          ref={composer}
          running={transcript.running || sending}
          disabled={false}
          mode={mode}
          onMode={setMode}
          onSend={(question) => ask(question)}
          onStop={stop}
          draftKey={current ?? "new"}
          placeholder={
            ready
              ? "Type what to change in the plan…"
              : transcript.turns.length
                ? "Ask a follow-up question…"
                : "Ask about a company, a sector, the economy or a portfolio…"
          }
        />
      </main>

      {dialog === "settings" && (
        <SettingsDialog status={status} onStatus={setStatus} onClose={() => setDialog(undefined)} />
      )}
      {dialog === "catalog" && (
        <CatalogDialog
          catalog={catalog}
          onClose={() => setDialog(undefined)}
          onUse={(prompt) => {
            setDialog(undefined);
            composer.current?.fill(prompt);
          }}
        />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map((each) => (
          <div key={each.id} className={`toast ${each.level}`}>
            {each.text}
          </div>
        ))}
      </div>
    </div>
  );
}
