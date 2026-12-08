// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** The page's entry: the app drawn into #root, behind a boundary that turns a crash into a way back. */
import { Component, type ErrorInfo, type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";

/**
 * A fault while drawing the page shows what happened and a Reload button, instead of an empty page. A
 * question that was running keeps running on the server, and the reload picks it up where it is.
 */
class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("TradingAgents page error:", error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="setup">
        <div className="setup-card">
          <h1>Something went wrong on this page</h1>
          <p className="muted">
            Your sessions are safe, and a question that was running goes on. Reload the page to continue.
          </p>
          <div className="callout error">{error.message}</div>
          <div className="row">
            <button type="button" className="primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                window.location.hash = "";
                window.location.reload();
              }}
            >
              Start new research
            </button>
          </div>
        </div>
      </div>
    );
  }
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <Boundary>
        <App />
      </Boundary>
    </StrictMode>,
  );
