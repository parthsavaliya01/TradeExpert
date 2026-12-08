// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The input: a question box that grows with what is typed, the mode it is asked in (Auto or Plan), and
 * Send, or Stop while a question runs. Enter sends; Shift+Enter starts a new line.
 */
import { forwardRef, type ReactElement, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Question } from "../../../src/contracts/events.js";
import type { Mode } from "../api.js";
import { Icon } from "./Icons.js";

export type ComposerHandle = { fill(text: string): void; focus(): void };

type Props = {
  running: boolean;
  disabled: boolean;
  mode: Mode;
  onMode(mode: Mode): void;
  /** Send the question; false when it could not be sent, which puts it back in the box. */
  onSend(text: string): Promise<boolean>;
  onStop(): void;
  placeholder: string;
  /** Where what is typed is kept until it is sent (the open session, or a new one), across reloads. */
  draftKey: string;
};

const DRAFT = "tradingagents-draft:";

/** The part of an example to select so that typing replaces it: its ticker, without an exchange suffix. */
function tickerIn(text: string): { start: number; end: number } | undefined {
  const listed =
    /\b(?:(?:X[A-Z]{3}|NSE|BSE):)?([A-Z][A-Z0-9-]{0,14})(?:\.(?:NS|BO))\b|\b(?:X[A-Z]{3}|NSE|BSE):([A-Z][A-Z0-9-]{0,14})\b/.exec(
      text,
    );
  if (listed) {
    const symbol = (listed[1] ?? listed[2]) as string;
    const start = listed.index + listed[0].indexOf(symbol);
    return { start, end: start + symbol.length };
  }
  // A US ticker: the first word in capitals that is not a common abbreviation.
  for (const match of text.matchAll(/\b[A-Z]{2,5}\b/g)) {
    if (!["DCF", "US", "EPS", "ETF", "IT", "AI", "GDP", "CPI"].includes(match[0]))
      return { start: match.index, end: match.index + match[0].length };
  }
  return undefined;
}

export const Composer = forwardRef<ComposerHandle, Props>(function Composer(
  { running, disabled, mode, onMode, onSend, onStop, placeholder, draftKey },
  ref,
): ReactElement {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const key = useRef(draftKey);
  // What was typed for this session comes back when it is opened again, or the page reloaded.
  useEffect(() => {
    key.current = draftKey;
    setText(localStorage.getItem(DRAFT + draftKey) ?? "");
  }, [draftKey]);
  useEffect(() => {
    if (text.trim()) localStorage.setItem(DRAFT + key.current, text);
    else localStorage.removeItem(DRAFT + key.current);
  }, [text]);
  useImperativeHandle(ref, () => ({
    fill(value: string) {
      setText(value);
      requestAnimationFrame(() => {
        const element = area.current;
        if (!element) return;
        element.focus();
        // Select the ticker in an example, so typing replaces it.
        const ticker = tickerIn(value);
        if (ticker) element.setSelectionRange(ticker.start, ticker.end);
        else element.setSelectionRange(value.length, value.length);
      });
    },
    focus() {
      area.current?.focus();
    },
  }));
  // biome-ignore lint/correctness/useExhaustiveDependencies: the box is measured again each time its text changes
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 260)}px`;
  }, [text]);
  useEffect(() => {
    if (!running) area.current?.focus();
  }, [running]);

  const send = () => {
    const question = text.trim();
    if (!question || running || disabled) return;
    setText("");
    // A question that could not be sent (no connection, a session busy elsewhere) is not lost.
    void onSend(question).then((sent) => {
      if (!sent) setText((now) => now || question);
    });
  };

  return (
    <div className="composer">
      <div className={`composer-box ${mode}`}>
        <textarea
          ref={area}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          aria-label="Your question"
        />
        <div className="composer-bar">
          <fieldset className="segmented" aria-label="Mode">
            <button
              type="button"
              aria-pressed={mode === "auto"}
              className={mode === "auto" ? "on" : ""}
              onClick={() => onMode("auto")}
              title="The agent decides how deep to go and which specialists to ask"
            >
              Auto
            </button>
            <button
              type="button"
              aria-pressed={mode === "plan"}
              className={mode === "plan" ? "on plan" : ""}
              onClick={() => onMode("plan")}
              title="The agent proposes a research plan first, for you to run or change"
            >
              Plan first
            </button>
          </fieldset>
          <span className="muted small hint">
            {mode === "plan"
              ? "You will review a plan before research starts"
              : "Enter to send · Shift+Enter for a new line · / to type"}
          </span>
          {running ? (
            <button type="button" className="primary stop" onClick={onStop} title="Stop this question">
              <Icon name="stop" /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={send}
              disabled={disabled || !text.trim()}
              title="Send (Enter)"
            >
              <Icon name="send" /> Ask
            </button>
          )}
        </div>
      </div>
      <p className="disclaimer muted small">
        Research, not advice. TradingAgents does not place trades. Check figures against their sources.
      </p>
    </div>
  );
});

/** A proposed plan, offered to run as it stands or to change. */
export function PlanBar({ onRun, onChange }: { onRun(): void; onChange(): void }): ReactElement {
  return (
    <div className="plan-bar">
      <div>
        <strong>Run this plan?</strong>
        <div className="muted small">
          Running it switches to Auto mode. To change it, type what to change.
        </div>
      </div>
      <div className="row">
        <button type="button" className="ghost" onClick={onChange}>
          Change it
        </button>
        <button type="button" className="primary" onClick={onRun}>
          <Icon name="check" /> Run it
        </button>
      </div>
    </div>
  );
}

/** The agent's questions: a choice for each (or words of one's own), sent together as the reply. */
export function QuestionsForm({
  questions,
  onAnswer,
}: {
  questions: Question[];
  onAnswer(reply: string): void;
}): ReactElement {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [own, setOwn] = useState<string[]>(() => questions.map(() => ""));
  const set = (list: string[], index: number, value: string) =>
    list.map((each, at) => (at === index ? value : each));
  const final = questions.map((_, index) => own[index]?.trim() || answers[index] || "");
  const complete = final.every(Boolean);
  return (
    <div className="questions">
      <div className="questions-title">
        <Icon name="sparkle" /> The agent needs a few answers to continue
      </div>
      {questions.map((question, index) => (
        <fieldset key={`${question.header}:${question.question}`} className="question-block">
          <legend>
            <span className="badge">{question.header}</span> {question.question}
          </legend>
          <div className="options">
            {question.options.map((option) => (
              <button
                key={option.label}
                type="button"
                className={`option ${answers[index] === option.label && !own[index] ? "on" : ""}`}
                onClick={() => {
                  setAnswers(set(answers, index, option.label));
                  setOwn(set(own, index, ""));
                }}
              >
                <span>{option.label}</span>
                {option.note && <span className="muted small">{option.note}</span>}
              </button>
            ))}
          </div>
          <input
            className="own"
            placeholder="Or type your own answer"
            value={own[index] ?? ""}
            onChange={(event) => setOwn(set(own, index, event.target.value))}
          />
        </fieldset>
      ))}
      <div className="row end">
        <button
          type="button"
          className="primary"
          disabled={!complete}
          onClick={() =>
            onAnswer(questions.map((question, index) => `${question.header}: ${final[index]}`).join("\n"))
          }
        >
          <Icon name="send" /> Send answers
        </button>
      </div>
    </div>
  );
}
