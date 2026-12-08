// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** An empty session: what the app does, how a question is worked, and questions to start from. */
import { type ReactElement, useState } from "react";
import type { StatusInfo } from "../../../src/web/protocol.js";
import { EXAMPLES } from "../examples.js";
import { Icon } from "./Icons.js";

export function Welcome({
  status,
  onPick,
  onSettings,
}: {
  status: StatusInfo;
  onPick(prompt: string): void;
  onSettings(): void;
}): ReactElement {
  const [group, setGroup] = useState(EXAMPLES[0]?.group ?? "");
  const shown = EXAMPLES.find((each) => each.group === group) ?? EXAMPLES[0];
  return (
    <div className="welcome">
      <h1>
        What would you like to <span className="accent">research</span>?
      </h1>
      <p className="lead">
        Ask about a company, a sector, the economy or a portfolio. A team of AI analysts reads the data, runs
        the numbers and answers with every figure linked to its source.
      </p>

      <div className="how">
        <div className="how-step">
          <Icon name="sparkle" />
          <div>
            <strong>1. Ask</strong>
            <span className="muted small">
              In plain words. Choose "Plan first" to review the approach before it runs.
            </span>
          </div>
        </div>
        <div className="how-step">
          <Icon name="users" />
          <div>
            <strong>2. Agents research</strong>
            <span className="muted small">
              Equity, Macro, Quant and Risk specialists read data and compute, live.
            </span>
          </div>
        </div>
        <div className="how-step">
          <Icon name="file" />
          <div>
            <strong>3. Get a sourced answer</strong>
            <span className="muted small">Click any [n] to see its source. Export a PDF report.</span>
          </div>
        </div>
      </div>

      {status.data !== "tauric" && (
        <button type="button" className="callout warn clickable" onClick={onSettings}>
          <Icon name="database" />
          <span>
            <strong>Limited market data.</strong> Only prices (Yahoo Finance) and prediction-market odds are
            available. Add a Tauric API key in Settings for statements, filings, news and macro data.
          </span>
        </button>
      )}

      <div className="examples">
        <div className="tabs" role="tablist">
          {EXAMPLES.map((each) => (
            <button
              key={each.group}
              type="button"
              role="tab"
              aria-selected={each.group === group}
              className={each.group === group ? "on" : ""}
              onClick={() => setGroup(each.group)}
            >
              {each.group}
            </button>
          ))}
        </div>
        <p className="muted small">{shown?.blurb}</p>
        <div className="example-grid">
          {shown?.examples.map((example) => (
            <button
              key={example.title}
              type="button"
              className="example"
              onClick={() => onPick(example.prompt)}
            >
              <span className="example-title">{example.title}</span>
              <span className="example-prompt">{example.prompt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
