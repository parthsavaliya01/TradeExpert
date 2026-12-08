// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** The specialist agents and the research methods (skills) the main agent can use, to learn and to start from. */
import type { ReactElement } from "react";
import type { CatalogInfo } from "../../../src/web/protocol.js";
import { EXAMPLES } from "../examples.js";
import { Icon } from "./Icons.js";
import { Dialog } from "./Markdown.js";

export function CatalogDialog({
  catalog,
  onUse,
  onClose,
}: {
  catalog: CatalogInfo | undefined;
  onUse(prompt: string): void;
  onClose(): void;
}): ReactElement {
  const examples = new Map(
    EXAMPLES.flatMap((group) => group.examples).map((example) => [example.skill, example.prompt]),
  );
  const groups = [...new Set(catalog?.skills.map((skill) => skill.group) ?? [])];
  return (
    <Dialog label="Agents and skills" wide onClose={onClose}>
      <header className="dialog-head">
        <h2>
          <Icon name="users" /> Agents and skills
        </h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
      </header>
      <p className="muted">
        The main agent plans each question. For depth it briefs these specialists, each researching in
        parallel with its own tools, and for a known kind of research it follows a skill.
      </p>
      <section className="dialog-section">
        <h3>Specialist agents</h3>
        <div className="card-grid">
          {catalog?.agents.map((agent) => (
            <div key={agent.name} className={`card agent-card agent-${agent.name}`}>
              <div className="card-title">
                {agent.label} {!agent.builtIn && <span className="badge">yours</span>}
              </div>
              <p className="small">{agent.description}</p>
              <div className="chips">
                {agent.tools.map((tool) => (
                  <span key={tool} className="chip">
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      {groups.map((group) => (
        <section key={group} className="dialog-section">
          <h3>{group}</h3>
          <div className="card-grid">
            {catalog?.skills
              .filter((skill) => skill.group === group)
              .map((skill) => (
                <button
                  key={skill.name}
                  type="button"
                  className="card skill-card"
                  onClick={() => onUse(examples.get(skill.name) ?? `Use the ${skill.name} method on `)}
                >
                  <div className="card-title">
                    {skill.name} {!skill.builtIn && <span className="badge">yours</span>}
                  </div>
                  <p className="small muted">{skill.description}</p>
                  <span className="link-button small">Try it →</span>
                </button>
              ))}
          </div>
        </section>
      ))}
      <footer className="dialog-foot muted small">
        Add your own as Markdown files in ~/.tauric/tradingagents/agents/ and skills/ (see docs/usage.md),
        then restart the app.
      </footer>
    </Dialog>
  );
}
