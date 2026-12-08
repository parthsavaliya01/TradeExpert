// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/** Small formatting helpers the views share. */
import type { Source } from "../../src/contracts/citations.js";

/** "12s", "3m 05s", "1h 02m". */
export function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** "1.2k", "3.4M". */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** A source as one line, as the terminal writes it: "price_history AAPL, 1y (Tauric, as of 2026-11-19)". */
export function sourceText(source: Source): string {
  if (source.tool === "run_agent") return `${source.source} report`;
  const about = [source.source, ...(source.asOf ? [`as of ${source.asOf}`] : [])].join(", ");
  return `${source.tool}${source.label ? ` ${source.label}` : ""} (${about})`;
}

/** The answer with its sources, as Markdown, for the clipboard. */
export function answerMarkdown(answer: string, sources: readonly Source[]): string {
  if (!sources.length) return answer.trim();
  return `${answer.trim()}\n\nSources:\n${sources.map((source) => `[${source.n}] ${sourceText(source)}`).join("\n")}`;
}

/** When a session was last used, as the sidebar groups it. */
export function dayGroup(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  if (date.getTime() >= start) return "Today";
  if (date.getTime() >= start - day) return "Yesterday";
  if (date.getTime() >= start - 7 * day) return "Previous 7 days";
  return "Older";
}

/** A tool's name as people read it: price_history → Price history. */
export function toolTitle(name: string): string {
  const words = name.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
