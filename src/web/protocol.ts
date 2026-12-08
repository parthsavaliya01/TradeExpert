// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * What the web server and the page say to each other, as types only: both sides import this file, so
 * it must import nothing that runs (the page is bundled for the browser, the server runs on Node).
 */
import type { EventEnvelope } from "../contracts/events.js";

/** One Server-Sent Event: an engine event (a completed answer with its citations numbered), the session's state, or a notice. */
export type Outgoing =
  | { kind: "event"; envelope: EventEnvelope; numbered?: string }
  | { kind: "state"; running: boolean; model: string }
  | { kind: "title"; title: string }
  | { kind: "notice"; level: "info" | "warn" | "error"; text: string };

export type StatusInfo = {
  app: string;
  title: string;
  version: string;
  /** Whether a model can answer now; `reason` says why not. */
  ready: boolean;
  reason?: string;
  model?: { provider: string; id: string; label: string; reasoning?: string };
  /** `tauric` with a Tauric API key (all data); `limited` without (prices from Yahoo, odds from Polymarket). */
  data: "tauric" | "limited";
  sync: boolean;
  usable: string[];
  problems: string[];
};

export type ModelOptionInfo = {
  id: string;
  name: string;
  role: "default" | "alt" | "fast";
  family?: string;
  context?: number;
  cost?: { input: number; output: number };
  reasoning: string[];
};

export type ProviderInfo = {
  id: string;
  label: string;
  connect: "key" | "signin" | "server";
  note: string;
  connected: boolean;
  default?: string;
  models: ModelOptionInfo[];
};

export type CatalogInfo = {
  agents: { name: string; label: string; description: string; tools: string[]; builtIn: boolean }[];
  skills: { name: string; description: string; group: string; builtIn: boolean }[];
};

export type SessionInfo = {
  id: string;
  created: string;
  updated: string;
  /** A few words that name it: the model's, after its first answer, or the question shortened. */
  title: string;
  /** The question it began with, in full. */
  question: string;
  turns: number;
};
