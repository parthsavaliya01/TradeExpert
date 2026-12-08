// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * What a question did while it researched: the data it read, what it computed, the specialist agents it
 * briefed (each with its own calls and report) and the skills it followed. Open while the question
 * runs, folded into one summary row once it is answered.
 */
import { type ReactElement, useEffect, useState } from "react";
import { duration, toolTitle } from "../format.js";
import { renderMarkdown } from "../markdown.js";
import {
  type AgentStep,
  countSteps,
  type PlanStep,
  type Step,
  type ToolStep,
  type Turn,
  withoutRawCitations,
} from "../transcript.js";
import { Icon, type IconName, Spinner } from "./Icons.js";
import { Markdown } from "./Markdown.js";

export function Activity({ turn }: { turn: Turn }): ReactElement | null {
  const running = turn.status === "running";
  const [open, setOpen] = useState(running);
  // Open while it runs; folded once the answer is written, so the answer is what is read.
  useEffect(() => {
    setOpen(running);
  }, [running]);
  const { tools, agents } = countSteps(turn);
  if (!turn.steps.length && !turn.plan.length && !running) return null;

  const parts = [
    tools ? `${tools} ${tools === 1 ? "tool call" : "tool calls"}` : "",
    agents ? `${agents} ${agents === 1 ? "agent" : "agents"}` : "",
  ].filter(Boolean);
  const label = running
    ? "Researching"
    : parts.length
      ? `Researched with ${parts.join(" and ")}`
      : "Research steps";

  return (
    <section className={`activity ${open ? "open" : ""}`}>
      <button type="button" className="activity-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {running ? <Spinner /> : <Icon name="check" className="ok" />}
        <span className="activity-title">{label}</span>
        {turn.durationMs !== undefined && <span className="muted">· {duration(turn.durationMs)}</span>}
        <Icon name="chevron" className="chev" />
      </button>
      {open && (
        <div className="activity-body">
          {turn.plan.length > 0 && <Plan steps={turn.plan} />}
          <ol className="steps">
            {turn.steps.map((step, index) => (
              <StepRow key={stepKey(step, index)} step={step} />
            ))}
            {running && turn.reasoning && (
              <li className="step thinking">
                <Icon name="brain" />
                <span className="step-text">{lastLine(turn.reasoning)}</span>
              </li>
            )}
            {running && !turn.reasoning && !turn.draft && (
              <li className="step thinking">
                <Spinner />
                <span className="step-text">Thinking…</span>
              </li>
            )}
          </ol>
        </div>
      )}
    </section>
  );
}

function stepKey(step: Step, index: number): string {
  if (step.kind === "tool") return step.call;
  if (step.kind === "agent") return step.run;
  return `${step.kind}:${index}`;
}

/** The last line of the model's thinking, as a glimpse of what it is weighing. */
function lastLine(text: string): string {
  const lines = text.trim().split(/\n+/);
  const line = lines.at(-1) ?? "";
  return line.length > 180 ? `…${line.slice(-180)}` : line;
}

function Plan({ steps }: { steps: PlanStep[] }): ReactElement {
  return (
    <div className="plan">
      <div className="plan-title">
        <Icon name="list" /> Plan
      </div>
      <ul>
        {steps.map((step, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the plan is replaced whole, and two steps may read the same
          <li key={`${index}:${step.text}`} className={`plan-step ${step.status}`}>
            <span className="plan-mark">
              {step.status === "done" ? <Icon name="check" /> : step.status === "active" ? <Spinner /> : null}
            </span>
            {step.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepRow({ step }: { step: Step }): ReactElement {
  switch (step.kind) {
    case "tool":
      return <ToolRow tool={step} />;
    case "agent":
      return <AgentCard agent={step} />;
    case "skill":
      return (
        <li className="step skill">
          <Icon name="book" />
          <span className="step-text">
            Following the <strong>{step.name}</strong> method
          </span>
        </li>
      );
    case "note":
      return (
        <li className="step note">
          <Icon name="sparkle" />
          <span className="step-text">{step.text}</span>
        </li>
      );
    case "info":
      return (
        <li className="step info">
          <Icon name="brain" />
          <span className="step-text">{step.text}</span>
        </li>
      );
  }
}

function toolIcon(tool: ToolStep): IconName {
  return tool.toolKind === "compute" ? "calc" : tool.toolKind === "agent" ? "users" : "database";
}

function ToolRow({ tool }: { tool: ToolStep }): ReactElement {
  const [open, setOpen] = useState(false);
  const hasPreview = Boolean(tool.preview?.rows.length);
  return (
    <li className={`step tool ${tool.status}`}>
      <div className="tool-line">
        {tool.status === "running" ? (
          <Spinner />
        ) : (
          <Icon name={tool.status === "failed" ? "alert" : toolIcon(tool)} />
        )}
        <span className="step-text">
          <strong>{toolTitle(tool.name)}</strong> <span className="muted">{tool.label}</span>
          {tool.status === "done" && tool.summary && !tool.preview?.replacesSummary && (
            <span className="tool-summary"> — {tool.summary}</span>
          )}
          {tool.status === "failed" && tool.error && <span className="tool-error"> — {tool.error}</span>}
        </span>
        <span className="tool-meta">
          {tool.source && <span className="badge">{tool.source}</span>}
          {tool.asOf && <span className="muted">as of {tool.asOf}</span>}
          {hasPreview && (
            <button type="button" className="link-button" onClick={() => setOpen(!open)}>
              {open ? "Hide" : "Preview"}
            </button>
          )}
        </span>
      </div>
      {open && tool.preview && (
        <div className="table-wrap preview">
          <table>
            <tbody>
              {tool.preview.rows.map((row, r) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a preview's rows are fixed once the call completes
                <tr key={`${r}:${row.join("|")}`}>
                  {row.map((cell, c) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a row's cells are fixed, and the column is the identity
                    <td key={`${c}:${cell}`} className={tool.preview?.right?.includes(c) ? "num" : undefined}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {tool.preview.more && <div className="muted small">and {tool.preview.more} more rows</div>}
        </div>
      )}
    </li>
  );
}

function AgentCard({ agent }: { agent: AgentStep }): ReactElement {
  const [open, setOpen] = useState(false);
  const running = agent.status === "running";
  const took = agent.ended ? new Date(agent.ended).getTime() - new Date(agent.started).getTime() : undefined;
  return (
    <li className={`step agent ${agent.status} agent-${agent.name}`}>
      <button type="button" className="agent-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {running ? <Spinner /> : <Icon name={agent.status === "failed" ? "alert" : "users"} />}
        <span className="agent-name">{agent.label}</span>
        <span className="muted">
          {running
            ? "researching"
            : agent.status === "done"
              ? "reported"
              : agent.status === "capped"
                ? "reached its limit"
                : "did not finish"}
          {agent.tools.length
            ? ` · ${agent.tools.length} ${agent.tools.length === 1 ? "call" : "calls"}`
            : ""}
          {took !== undefined ? ` · ${duration(took)}` : ""}
        </span>
        <Icon name="chevron" className={`chev ${open ? "down" : ""}`} />
      </button>
      {open && (
        <div className="agent-body">
          <ol className="steps nested">
            {agent.tools.map((tool) => (
              <ToolRow key={tool.call} tool={tool} />
            ))}
          </ol>
          {agent.report && (
            <details className="agent-report">
              <summary>Report to the main agent</summary>
              <Markdown html={renderMarkdown(withoutRawCitations(agent.report))} />
            </details>
          )}
          {agent.error && <div className="tool-error">{agent.error}</div>}
        </div>
      )}
    </li>
  );
}
