// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The sessions the web app has open. Each is a terminal-style Session (one file, one lock) with the
 * events it has shown so far, so a browser that connects, reconnects or reloads mid-question reads the
 * whole conversation from the start and then follows it live. A question runs on the server whether or
 * not a browser is watching: closing the tab never stops it; the Stop button does.
 */

import { reportPdf } from "../cli/report/pdf.js";
import { lastReport } from "../cli/report/report.js";
import { transcriptMarkdown } from "../cli/transcript-export.js";
import { emptyTranscript, reduceTranscript, type TranscriptState } from "../cli/transcript-state.js";
import {
  type EventEnvelope,
  errorText,
  type Mode,
  type ModelRoute,
  numberCitations,
  VERSION,
} from "../contracts/index.js";
import {
  deleteSession,
  listSessions,
  Session,
  SessionError,
  type SessionSummary,
  type Turn,
  tauricSessions,
} from "../engine/index.js";
import type { Outgoing } from "./protocol.js";
import type { Runtime } from "./runtime.js";
import type { Titles } from "./titles.js";

type Listener = (message: Outgoing) => void;

/** At most this many sessions stay open at once; the least recently used idle one is closed first. */
const OPEN_MAX = 8;

class OpenSession {
  readonly events: EventEnvelope[] = [];
  readonly notices: Outgoing[] = [];
  readonly listeners = new Set<Listener>();
  turn: Turn | undefined;
  used = Date.now();

  /** `route`: the model the session runs on, which also names it. */
  constructor(
    readonly session: Session,
    public route: ModelRoute,
  ) {
    this.events.push(...session.replay.events);
  }

  get id(): string {
    return this.session.id;
  }

  get running(): boolean {
    return this.turn !== undefined;
  }

  get model(): string {
    return this.session.engine.model;
  }

  send(message: Outgoing): void {
    for (const listener of this.listeners) listener(message);
  }

  notice(level: "info" | "warn" | "error", text: string): void {
    const message: Outgoing = { kind: "notice", level, text };
    this.notices.push(message);
    this.send(message);
  }

  state(): Outgoing {
    return { kind: "state", running: this.running, model: this.model };
  }
}

/** An event as the browser reads it: a completed answer comes with its citations numbered [1], [2]. */
export function outgoing(envelope: EventEnvelope): Outgoing {
  const { event } = envelope;
  if (event.type === "turn.completed")
    return { kind: "event", envelope, numbered: numberCitations(event.answer, event.sources ?? []) };
  return { kind: "event", envelope };
}

export class WebSessions {
  private readonly open = new Map<string, OpenSession>();
  /** Opening a session takes its lock: two opens of one id wait for the first. */
  private readonly opening = new Map<string, Promise<OpenSession>>();

  constructor(
    private readonly runtime: Runtime,
    private readonly titles: Titles,
  ) {}

  /** The sessions here, newest first, each with its short title and the question it began with. */
  async list(): Promise<(SessionSummary & { question: string })[]> {
    const listed = await listSessions(this.runtime.paths.home);
    return listed.map((each) => ({
      ...each,
      question: each.title,
      title: this.titles.of(each.id, each.title),
    }));
  }

  /** A new session on the model the app would choose now. */
  async start(): Promise<OpenSession> {
    const choice = await this.runtime.choose();
    if (choice.kind !== "ready") throw new SessionError(choice.reason);
    const runs = await this.runtime.runsOn(choice.settings);
    let open: OpenSession | undefined;
    const session = await Session.start(
      this.runtime.paths.home,
      runs.build,
      (problem) => open?.notice("warn", problem),
      runs.sync,
    );
    open = new OpenSession(session, runs.model);
    if (runs.notice) open.notice("info", runs.notice);
    await this.keep(open);
    return open;
  }

  /** Session `id`, opened (resumed) when it is not open yet. */
  get(id: string): Promise<OpenSession> {
    const already = this.open.get(id);
    if (already) {
      already.used = Date.now();
      return Promise.resolve(already);
    }
    const pending = this.opening.get(id);
    if (pending) return pending;
    const opening = this.resume(id).finally(() => this.opening.delete(id));
    this.opening.set(id, opening);
    return opening;
  }

  private async resume(id: string): Promise<OpenSession> {
    const choice = await this.runtime.choose({}, id);
    if (choice.kind !== "ready") throw new SessionError(choice.reason);
    const runs = await this.runtime.runsOn(choice.settings);
    let open: OpenSession | undefined;
    const early: string[] = [];
    const session = await Session.resume(
      this.runtime.paths.home,
      id,
      runs.replayKey,
      runs.build,
      (problem) => (open ? open.notice("warn", problem) : early.push(problem)),
      runs.sync,
    );
    open = new OpenSession(session, runs.model);
    for (const problem of early) open.notice("warn", problem);
    if (session.replay.interrupted)
      open.notice(
        "warn",
        "The last question in this session did not finish: the session ended while it ran.",
      );
    await this.keep(open);
    return open;
  }

  /** Keep `open`, closing the least recently used idle session when too many are open. */
  private async keep(open: OpenSession): Promise<void> {
    this.open.set(open.id, open);
    if (this.open.size <= OPEN_MAX) return;
    const idle = [...this.open.values()]
      .filter((each) => each !== open && !each.running && each.listeners.size === 0)
      .sort((a, b) => a.used - b.used)[0];
    if (idle) await this.close(idle.id);
  }

  /** Follow session `id`: everything it has shown after `after` (an event's seq), then each message live. */
  async follow(id: string, after: number, listener: Listener): Promise<() => void> {
    const open = await this.get(id);
    for (const envelope of open.events) if (envelope.seq > after) listener(outgoing(envelope));
    for (const notice of open.notices) listener(notice);
    const title = this.titles.get(id);
    if (title) listener({ kind: "title", title });
    listener(open.state());
    open.listeners.add(listener);
    return () => open.listeners.delete(listener);
  }

  /** Ask `question` in session `id`; the answer arrives to its followers. Refused while a question runs. */
  async ask(id: string, question: string, mode: Mode): Promise<void> {
    const open = await this.get(id);
    if (open.running)
      throw new SessionError("A question is already running in this session. Stop it or wait.");
    const turn = open.session.ask(question, { mode });
    open.turn = turn;
    open.send(open.state());
    void (async () => {
      let answer: string | undefined;
      try {
        for await (const envelope of turn.events) {
          open.events.push(envelope);
          open.send(outgoing(envelope));
          if (envelope.event.type === "turn.completed" && !envelope.parent) answer = envelope.event.answer;
        }
        await turn.outcome;
      } catch (error) {
        open.notice("error", errorText(error));
      } finally {
        open.turn = undefined;
        open.used = Date.now();
        open.send(open.state());
      }
      // A session that has answered is named once, from its first question, while nothing else runs.
      if (answer !== undefined && !this.titles.get(id)) this.name(open, answer);
    })();
  }

  /** Name session `open` from its first question and `answer`, and tell those following it. */
  private name(open: OpenSession, answer: string): void {
    const first = open.events.find((each) => each.event.type === "turn.started");
    const question = first?.event.type === "turn.started" ? first.event.question : undefined;
    if (!question) return;
    // The first turn's own answer when it had one; else the latest (its first question was stopped or failed).
    const firstAnswer = open.events.find(
      (each) => each.event.type === "turn.completed" && !each.parent && each.turn === first?.turn,
    );
    const said = firstAnswer?.event.type === "turn.completed" ? firstAnswer.event.answer : answer;
    void this.titles.name(open.id, question, said, this.runtime.clientOf(open.route)).then((title) => {
      if (title) open.send({ kind: "title", title });
    });
  }

  /** Stop the question running in session `id`, if any; it ends and is saved as stopped. */
  stop(id: string): boolean {
    const turn = this.open.get(id)?.turn;
    turn?.cancel();
    return turn !== undefined;
  }

  /** Run every open session on the model the app would choose now, from its next question. */
  async switchAll(): Promise<void> {
    for (const open of this.open.values()) {
      const choice = await this.runtime.choose({}, open.id);
      if (choice.kind !== "ready") continue;
      const runs = await this.runtime.runsOn(choice.settings);
      open.route = runs.model;
      open.session.switchTo({
        build: runs.build,
        route: runs.route,
        replayKey: runs.replayKey,
        ...(runs.sync ? { sync: runs.sync } : {}),
      });
      open.send(open.state());
    }
  }

  /** Start copying every open session to the Tauric account (sync just turned on). */
  syncAll(): void {
    const { tauricKey } = this.runtime.settings;
    if (!tauricKey) return;
    for (const open of this.open.values()) {
      const model = this.runtime.settings.model;
      if (model) open.session.syncWith(this.runtime.syncTo(tauricKey, model));
    }
  }

  /** Delete session `id` here (and its copy in the Tauric account when sync is on). */
  async delete(id: string): Promise<void> {
    const open = this.open.get(id);
    if (open?.running) throw new SessionError("Stop the running question before deleting this session.");
    if (open) await this.close(id);
    const { sync, tauricKey } = this.runtime.settings;
    await deleteSession(
      this.runtime.paths.home,
      id,
      sync && tauricKey ? tauricSessions(tauricKey) : undefined,
    );
    await this.titles.forget(id);
  }

  async close(id: string): Promise<void> {
    const open = this.open.get(id);
    if (!open) return;
    this.open.delete(id);
    await open.session.close();
  }

  async closeAll(): Promise<void> {
    for (const open of this.open.values()) open.turn?.cancel();
    await Promise.allSettled([...this.open.keys()].map((id) => this.close(id)));
  }

  /** The session's transcript as the terminal would draw it, for its exports. */
  private async transcript(id: string): Promise<{ state: TranscriptState; open: OpenSession }> {
    const open = await this.get(id);
    return { state: open.events.reduce(reduceTranscript, emptyTranscript), open };
  }

  /** The whole conversation as Markdown, as `/export md` writes it. */
  async markdown(id: string): Promise<string> {
    const { state } = await this.transcript(id);
    return transcriptMarkdown(state.done);
  }

  /** The last answer as a PDF report, as `/export pdf` writes it; undefined when there is no answer yet. */
  async pdf(id: string): Promise<Uint8Array | undefined> {
    const { state, open } = await this.transcript(id);
    const report = lastReport(state.done, { session: id, model: open.model, version: VERSION });
    return report ? reportPdf(report) : undefined;
  }
}
