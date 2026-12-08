// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * A session as the page shows it: a pure fold over the engine's events, as the terminal's transcript
 * is, so a reload, a reconnection and a live question all draw the same thing from the same events.
 */
import type { Source } from "../../src/contracts/citations.js";
import type { EventEnvelope, Preview, Question, Usage } from "../../src/contracts/events.js";
import type { Outgoing } from "../../src/web/protocol.js";

export type ToolStep = {
  kind: "tool";
  call: string;
  name: string;
  label: string;
  toolKind?: string;
  status: "running" | "done" | "failed";
  summary?: string;
  source?: string;
  evidence?: string;
  asOf?: string;
  preview?: Preview;
  error?: string;
};

export type AgentStep = {
  kind: "agent";
  run: string;
  name: string;
  label: string;
  status: "running" | "done" | "failed" | "capped";
  tools: ToolStep[];
  report?: string;
  error?: string;
  started: string;
  ended?: string;
};

export type Step =
  | ToolStep
  | AgentStep
  | { kind: "note"; text: string }
  | { kind: "skill"; name: string }
  | { kind: "info"; text: string };

export type PlanStep = { text: string; status: "pending" | "active" | "done" | "skipped" };

export type Turn = {
  id: string;
  question: string;
  mode: "auto" | "plan";
  started: string;
  status: "running" | "completed" | "cancelled" | "failed";
  steps: Step[];
  plan: PlanStep[];
  /** The main agent's text while it writes; set aside as a note when it goes on to call a tool. */
  draft: string;
  reasoning: string;
  answer?: string;
  sources: Source[];
  usage?: Usage;
  liveUsage?: Usage;
  durationMs?: number;
  error?: { message: string; hint?: string };
  questions?: Question[];
  notices: { level: "info" | "warn" | "error"; text: string }[];
  /** Whether the main agent carried research out (computed, or asked an agent): a plan-mode turn that did not proposed a plan. */
  worked: boolean;
};

export type Transcript = {
  turns: Turn[];
  /** The last event's sequence number, to reconnect from. */
  seq: number;
  running: boolean;
  model: string;
  notices: { level: "info" | "warn" | "error"; text: string }[];
  /** The session's short title, once it has one. */
  title?: string;
};

export const emptyTranscript: Transcript = { turns: [], seq: -1, running: false, model: "", notices: [] };

/** Tools that keep the books: not shown as steps of the research. */
const QUIET = new Set(["update_plan", "evidence", "ask_user", "run_agent", "recall_memory"]);

/** A citation as the model writes it while the answer streams ([e7], [e3-e6, e9]): hidden until numbered. */
const RAW_CITATION =
  /\s?\[\s*e[1-9]\d*(?:\s*[-–—]\s*e[1-9]\d*)?(?:\s*[,;]\s*e[1-9]\d*(?:\s*[-–—]\s*e[1-9]\d*)?)*\s*\]/g;

export function withoutRawCitations(text: string): string {
  return text.replace(RAW_CITATION, "");
}

export function reduce(state: Transcript, message: Outgoing): Transcript {
  if (message.kind === "state") return { ...state, running: message.running, model: message.model };
  if (message.kind === "title") return { ...state, title: message.title };
  if (message.kind === "notice") {
    // Said once, however often the stream reconnects.
    if (state.notices.some((each) => each.text === message.text)) return state;
    return { ...state, notices: [...state.notices, { level: message.level, text: message.text }] };
  }
  const { envelope } = message;
  if (envelope.seq <= state.seq) return state;
  const next = { ...state, seq: envelope.seq };
  const { event } = envelope;
  if (event.type === "turn.started") {
    const turn: Turn = {
      id: envelope.turn ?? `t${state.turns.length + 1}`,
      question: event.question,
      mode: event.mode,
      started: envelope.ts,
      status: "running",
      steps: [],
      plan: [],
      draft: "",
      reasoning: "",
      sources: [],
      notices: [],
      worked: false,
    };
    return { ...next, turns: [...state.turns, turn] };
  }
  const index = state.turns.findIndex((turn) => turn.id === envelope.turn);
  const current = state.turns[index];
  if (!current) return next;
  const turn = onTurn(current, envelope, message.numbered);
  const turns = state.turns.slice();
  turns[index] = turn;
  return { ...next, turns };
}

function onTurn(turn: Turn, envelope: EventEnvelope, numbered: string | undefined): Turn {
  const { event, parent, run } = envelope;
  const main = parent === undefined;
  switch (event.type) {
    case "model.text.delta":
      return main ? { ...turn, draft: turn.draft + event.text } : turn;
    case "model.reasoning.delta":
      return main ? { ...turn, reasoning: turn.reasoning + event.text } : turn;
    case "tool.called": {
      const step: ToolStep = {
        kind: "tool",
        call: event.call,
        name: event.name,
        label: event.label,
        ...(event.kind ? { toolKind: event.kind } : {}),
        status: "running",
      };
      if (!main) return withAgent(turn, run, (agent) => ({ ...agent, tools: [...agent.tools, step] }));
      // What the main agent wrote before going on is a note on the way, not the answer.
      const note = withoutRawCitations(turn.draft).trim();
      const steps: Step[] = note ? [...turn.steps, { kind: "note", text: note }] : [...turn.steps];
      const worked = turn.worked || event.kind === "compute" || event.kind === "agent";
      if (event.name === "use_skill") {
        const name = (event.args as { name?: unknown } | null)?.name;
        steps.push({ kind: "skill", name: typeof name === "string" ? name : "a skill" });
      } else if (!QUIET.has(event.name)) steps.push(step);
      return { ...turn, steps, draft: "", reasoning: "", worked };
    }
    case "tool.completed":
      return withTool(turn, event.call, (tool) => ({
        ...tool,
        status: "done",
        summary: event.summary,
        ...(event.source ? { source: event.source } : {}),
        ...(event.evidence ? { evidence: event.evidence } : {}),
        ...(event.asOf ? { asOf: event.asOf } : {}),
        ...(event.preview ? { preview: event.preview } : {}),
      }));
    case "tool.failed":
      return withTool(turn, event.call, (tool) => ({
        ...tool,
        status: "failed",
        error: event.error.message,
      }));
    case "agent.started": {
      if (main) return turn;
      const agent: AgentStep = {
        kind: "agent",
        run: run ?? event.agent,
        name: event.agent,
        label: event.label ?? event.agent,
        status: "running",
        tools: [],
        started: envelope.ts,
      };
      return { ...turn, steps: [...turn.steps, agent], worked: true };
    }
    case "agent.completed":
      return main
        ? turn
        : withAgent(turn, run, (agent) => ({
            ...agent,
            status: "done",
            report: event.report,
            ended: envelope.ts,
          }));
    case "agent.failed":
      return main
        ? turn
        : withAgent(turn, run, (agent) => ({
            ...agent,
            status: "failed",
            error: event.error.message,
            ended: envelope.ts,
          }));
    case "agent.capped":
      return main
        ? turn
        : withAgent(turn, run, (agent) => ({
            ...agent,
            status: "capped",
            ...(event.report ? { report: event.report } : {}),
            ended: envelope.ts,
          }));
    case "plan.updated":
      return main ? { ...turn, plan: event.steps } : turn;
    case "question.asked":
      return main ? { ...turn, questions: event.questions } : turn;
    case "memory.written":
      return { ...turn, steps: [...turn.steps, { kind: "info", text: `Saved a ${event.kind} to memory` }] };
    case "memory.recalled":
      return event.entries
        ? { ...turn, steps: [...turn.steps, { kind: "info", text: `Recalled ${event.entries} from memory` }] }
        : turn;
    case "compaction.completed":
      return {
        ...turn,
        steps: [
          ...turn.steps,
          { kind: "info", text: `Summarized ${event.turns} earlier questions to make room` },
        ],
      };
    case "notice":
      // The main agent's warnings, and a source no key reaches whoever met it; retries and caps are quiet.
      if ((main && event.level !== "info") || event.code === "capability_unavailable")
        return turn.notices.some((each) => each.text === event.text)
          ? turn
          : { ...turn, notices: [...turn.notices, { level: event.level, text: event.text }] };
      return turn;
    case "usage.updated":
      return main ? { ...turn, liveUsage: event.usage } : turn;
    case "turn.completed":
      return {
        ...turn,
        status: "completed",
        answer: numbered ?? event.answer,
        sources: event.sources ?? [],
        usage: event.usage,
        durationMs: event.durationMs,
        draft: "",
        reasoning: "",
        steps: settle(turn.steps),
      };
    case "turn.cancelled":
      return { ...turn, status: "cancelled", reasoning: "", steps: settle(turn.steps) };
    case "turn.failed":
      return {
        ...turn,
        status: "failed",
        reasoning: "",
        error: { message: event.error.message, ...(event.error.hint ? { hint: event.error.hint } : {}) },
        steps: settle(turn.steps),
      };
    default:
      return turn;
  }
}

/** A turn that ended leaves nothing running: what was still running stopped with it. */
function settle(steps: Step[]): Step[] {
  return steps.map((step) =>
    step.kind === "tool" && step.status === "running"
      ? { ...step, status: "failed", error: "stopped" }
      : step.kind === "agent" && step.status === "running"
        ? { ...step, status: "failed", error: "stopped" }
        : step,
  );
}

function withAgent(turn: Turn, run: string | undefined, change: (agent: AgentStep) => AgentStep): Turn {
  return {
    ...turn,
    steps: turn.steps.map((step) => (step.kind === "agent" && step.run === run ? change(step) : step)),
  };
}

function withTool(turn: Turn, call: string, change: (tool: ToolStep) => ToolStep): Turn {
  return {
    ...turn,
    steps: turn.steps.map((step) => {
      if (step.kind === "tool" && step.call === call) return change(step);
      if (step.kind === "agent" && step.tools.some((tool) => tool.call === call))
        return { ...step, tools: step.tools.map((tool) => (tool.call === call ? change(tool) : tool)) };
      return step;
    }),
  };
}

/** Whether the session's last turn proposed a plan that can run as it stands. */
export function planReady(transcript: Transcript): boolean {
  const last = transcript.turns.at(-1);
  return (
    !transcript.running &&
    last?.mode === "plan" &&
    last.status === "completed" &&
    !last.questions?.length &&
    !last.worked &&
    Boolean(last.answer?.trim())
  );
}

/** The questions the last turn asked, still unanswered. */
export function pendingQuestions(transcript: Transcript): Question[] | undefined {
  const last = transcript.turns.at(-1);
  if (transcript.running || last?.status !== "completed") return undefined;
  return last.questions?.length ? last.questions : undefined;
}

/** How many data calls and agents a turn used, for its summary row. */
export function countSteps(turn: Turn): { tools: number; agents: number } {
  let tools = 0;
  let agents = 0;
  for (const step of turn.steps) {
    if (step.kind === "tool") tools++;
    if (step.kind === "agent") {
      agents++;
      tools += step.tools.length;
    }
  }
  return { tools, agents };
}
