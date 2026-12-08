// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * One question and its answer: the question, the research it took, the answer as it streams and then
 * as written with its citations numbered, the numbered sources, and what the turn took.
 */
import { type MouseEvent, type ReactElement, useMemo, useState } from "react";
import type { Source } from "../../../src/contracts/citations.js";
import { answerMarkdown, compact, duration, sourceText } from "../format.js";
import { download, renderMarkdown, tableCsv } from "../markdown.js";
import { type Turn, withoutRawCitations } from "../transcript.js";
import { Activity } from "./Activity.js";
import { Icon } from "./Icons.js";
import { Markdown } from "./Markdown.js";

/** The text the reply to "Carry out the plan." is sent as: shown as a short label instead. */
export const RUN_PLAN = "Carry out the plan.";

export function TurnView({
  turn,
  pdfUrl,
  last,
  onRetry,
}: {
  turn: Turn;
  pdfUrl: string | undefined;
  last: boolean;
  /** Ask this turn's question again; given for the last turn when it failed or was stopped. */
  onRetry?: () => void;
}): ReactElement {
  const [copied, setCopied] = useState(false);
  const [focus, setFocus] = useState<number | undefined>();
  const answerHtml = useMemo(
    () => (turn.answer ? renderMarkdown(turn.answer, { cite: true }) : ""),
    [turn.answer],
  );
  const draftHtml = useMemo(
    () => (turn.draft ? renderMarkdown(withoutRawCitations(turn.draft)) : ""),
    [turn.draft],
  );
  const copy = async () => {
    if (!turn.answer) return;
    await navigator.clipboard.writeText(answerMarkdown(turn.answer, turn.sources));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  // A citation chip shows its source below the answer, highlighted; a table's CSV button saves it.
  const onAnswerClick = (event: MouseEvent<HTMLDivElement>) => {
    const csv = (event.target as HTMLElement).closest<HTMLElement>("[data-csv]");
    const table = csv?.closest(".table-block")?.querySelector("table");
    if (table) {
      const tables = [...event.currentTarget.querySelectorAll("table")];
      const n = tables.indexOf(table) + 1;
      download(`tradingagents-table-${n}.csv`, tableCsv(table), "text/csv;charset=utf-8");
      return;
    }
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-cite]");
    if (!target) return;
    const n = Number(target.dataset.cite);
    setFocus(n);
    document.getElementById(`src-${turn.id}-${n}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <article className="turn">
      <div className="question">
        <div className="bubble">
          {turn.question === RUN_PLAN ? (
            <span className="run-plan">
              <Icon name="check" /> Run the plan
            </span>
          ) : (
            turn.question
          )}
        </div>
        {turn.mode === "plan" && <span className="mode-tag">Plan mode</span>}
      </div>

      <Activity turn={turn} />

      {turn.status === "running" && draftHtml && <Markdown className="answer streaming" html={draftHtml} />}

      {turn.answer && <Markdown className="answer" html={answerHtml} onClick={onAnswerClick} />}

      {turn.sources.length > 0 && <Sources turn={turn} sources={turn.sources} focus={focus} />}

      {turn.notices.map((notice) => (
        <div key={notice.text} className={`callout ${notice.level}`}>
          <Icon name="alert" /> {notice.text}
        </div>
      ))}

      {turn.status === "cancelled" && (
        <div className="callout warn">
          <Icon name="stop" />
          <div className="grow">Stopped. {turn.answer ? "" : "Try again, or ask something else."}</div>
          {onRetry && <RetryButton onRetry={onRetry} />}
        </div>
      )}
      {turn.status === "failed" && turn.error && (
        <div className="callout error">
          <Icon name="alert" />
          <div className="grow">
            <strong>This question failed.</strong> {turn.error.message}
            {turn.error.hint && <div className="muted">{turn.error.hint}</div>}
          </div>
          {onRetry && <RetryButton onRetry={onRetry} />}
        </div>
      )}

      {turn.status === "completed" && turn.answer && (
        <footer className="turn-foot">
          <button type="button" className="ghost small" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} /> {copied ? "Copied" : "Copy"}
          </button>
          {last && pdfUrl && (
            <a className="ghost small button" href={pdfUrl} download>
              <Icon name="download" /> PDF report
            </a>
          )}
          <span className="muted small">
            {turn.durationMs !== undefined && duration(turn.durationMs)}
            {turn.usage &&
              ` · ${compact(turn.usage.inputTokens)} in · ${compact(turn.usage.outputTokens)} out`}
          </span>
        </footer>
      )}
      {turn.status === "running" && turn.liveUsage && (
        <div className="muted small live-usage">
          {compact(turn.liveUsage.inputTokens + turn.liveUsage.outputTokens)} tokens so far
        </div>
      )}
    </article>
  );
}

function RetryButton({ onRetry }: { onRetry(): void }): ReactElement {
  return (
    <button type="button" className="ghost small retry" onClick={onRetry} title="Ask the same question again">
      <Icon name="refresh" /> Try again
    </button>
  );
}

function Sources({
  turn,
  sources,
  focus,
}: {
  turn: Turn;
  sources: Source[];
  focus: number | undefined;
}): ReactElement {
  const [open, setOpen] = useState(sources.length <= 6);
  const shown = open || focus !== undefined ? sources : sources.slice(0, 6);
  return (
    <section className="sources">
      <div className="sources-title">
        <Icon name="database" /> Sources
      </div>
      <ol>
        {shown.map((source) => (
          <li
            key={source.n}
            id={`src-${turn.id}-${source.n}`}
            className={focus === source.n ? "focus" : undefined}
          >
            <span className="src-n">{source.n}</span>
            <span>{sourceText(source)}</span>
          </li>
        ))}
      </ol>
      {!open && focus === undefined && sources.length > 6 && (
        <button type="button" className="link-button" onClick={() => setOpen(true)}>
          Show all {sources.length} sources
        </button>
      )}
    </section>
  );
}
