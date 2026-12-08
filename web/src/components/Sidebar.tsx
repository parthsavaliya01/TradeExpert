// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** The sessions, newest first and grouped by day, with search, a new-research button and the app's menu. */
import { type ReactElement, useMemo, useState } from "react";
import type { SessionInfo } from "../../../src/web/protocol.js";
import { dayGroup } from "../format.js";
import { Icon } from "./Icons.js";

export function Sidebar({
  sessions,
  current,
  open,
  theme,
  onNew,
  onOpen,
  onDelete,
  onSettings,
  onCatalog,
  onTheme,
  onClose,
}: {
  sessions: SessionInfo[];
  current: string | undefined;
  open: boolean;
  theme: "dark" | "light";
  onNew(): void;
  onOpen(id: string): void;
  onDelete(id: string): void;
  onSettings(): void;
  onCatalog(): void;
  onTheme(): void;
  onClose(): void;
}): ReactElement {
  const [query, setQuery] = useState("");
  const [confirm, setConfirm] = useState<string | undefined>();
  const grouped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const shown = sessions.filter((session) => session.turns > 0 || session.id === current);
    // A search finds a session by its title or by the question it began with.
    const matched = needle
      ? shown.filter((session) => `${session.title}\n${session.question}`.toLowerCase().includes(needle))
      : shown;
    const groups = new Map<string, SessionInfo[]>();
    for (const session of matched) {
      const group = dayGroup(session.updated);
      groups.set(group, [...(groups.get(group) ?? []), session]);
    }
    return [...groups.entries()];
  }, [sessions, query, current]);

  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <img className="brand-logo logo-for-dark" src="/logo-dark.svg" alt="Tauric Research" />
          <img className="brand-logo logo-for-light" src="/logo-light.svg" alt="Tauric Research" />
          <div className="brand-name">TradingAgents</div>
        </div>
        <button type="button" className="primary new" onClick={onNew}>
          <Icon name="plus" /> New research
        </button>
        <label className="search">
          <Icon name="search" />
          <input
            placeholder="Search sessions"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <nav className="session-list" aria-label="Sessions">
          {grouped.length === 0 && (
            <p className="muted small empty">Your research sessions will appear here.</p>
          )}
          {grouped.map(([group, items]) => (
            <div key={group} className="session-group">
              <div className="session-group-title">{group}</div>
              {items.map((session) => (
                <div key={session.id} className={`session ${session.id === current ? "on" : ""}`}>
                  {confirm === session.id ? (
                    <div className="confirm">
                      <span className="small">Delete this session?</span>
                      <button
                        type="button"
                        className="danger small"
                        onClick={() => {
                          setConfirm(undefined);
                          onDelete(session.id);
                        }}
                      >
                        Delete
                      </button>
                      <button type="button" className="ghost small" onClick={() => setConfirm(undefined)}>
                        Keep
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="session-open"
                        onClick={() => onOpen(session.id)}
                        title={session.question || session.title}
                      >
                        {session.title || "New research"}
                      </button>
                      <button
                        type="button"
                        className="icon-button session-delete"
                        onClick={() => setConfirm(session.id)}
                        aria-label="Delete session"
                        title="Delete"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button type="button" className="ghost" onClick={onCatalog}>
            <Icon name="users" /> Agents and skills
          </button>
          <button type="button" className="ghost" onClick={onSettings}>
            <Icon name="settings" /> Settings
          </button>
          <button type="button" className="ghost" onClick={onTheme} aria-label="Switch theme">
            <Icon name={theme === "dark" ? "sun" : "moon"} /> {theme === "dark" ? "Light" : "Dark"} theme
          </button>
        </div>
      </aside>
    </>
  );
}
