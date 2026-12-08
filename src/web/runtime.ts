// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * What the web app runs on: the settings as the terminal resolves them (config.json, the environment,
 * stored keys), the model a session runs on, and its engine. It mirrors the terminal's startup in
 * cli/main.tsx without a terminal: nothing here asks a question; a model that cannot be used is said,
 * and the browser's setup saves what is missing.
 */

import { resolveStartup, type StartupDeps } from "../cli/startup.js";
import type { CredentialName } from "../config/credentials.js";
import {
  loadSettings,
  type Paths,
  type Settings,
  saveCredential,
  saveModel,
  saveServer,
  saveSync,
} from "../config/index.js";
import {
  APP_NAME,
  type ModelClient,
  type ModelRoute,
  type ProviderId,
  type RouteName,
  type Sampling,
  VERSION,
} from "../contracts/index.js";
import {
  type Catalog,
  chatgptAuth,
  createEngine,
  dataToolNames,
  type EngineBuilder,
  loadCatalog,
  modelReplayKey,
  resolveContextWindow,
  routeOf,
  type SyncSetup,
  savedRoute,
  tauricSessions,
} from "../engine/index.js";
import { providerOf } from "../models/providers.js";

/** What a session runs on: its model, the engine builder, and where it is copied when sync is on. */
export type RunsOn = {
  model: ModelRoute;
  route: RouteName;
  replayKey: string;
  build: EngineBuilder;
  sync?: SyncSetup;
  /** Said once when the model's context window had to be assumed. */
  notice?: string;
};

/** The model the app would run a session on now, or why there is none. */
export type Choice =
  | { kind: "ready"; settings: Settings & { model: ModelRoute } }
  | { kind: "none"; reason: string };

export class Runtime {
  /** Every key found or saved while the app runs, kept out of what a model's error says. */
  private readonly keys: string[] = [];
  private constructor(
    readonly paths: Paths,
    private catalogNow: Catalog | undefined,
    private settingsNow: Settings,
  ) {
    this.keys.push(...settingsNow.keys);
  }

  static async open(paths: Paths): Promise<Runtime> {
    const catalog = await loadCatalog(
      { agents: paths.agents, skills: paths.skills, shared: paths.sharedSkills },
      dataToolNames(),
    ).catch(() => undefined);
    return new Runtime(paths, catalog, await loadSettings(process.env, { paths }));
  }

  get settings(): Settings {
    return this.settingsNow;
  }

  get catalog(): Catalog | undefined {
    return this.catalogNow;
  }

  /** Read config.json, the environment and the stored keys again (after the browser saved something). */
  async reload(): Promise<Settings> {
    this.settingsNow = await loadSettings(process.env, { paths: this.paths });
    for (const key of this.settingsNow.keys) if (!this.keys.includes(key)) this.keys.push(key);
    return this.settingsNow;
  }

  signedIn(): Promise<boolean> {
    return chatgptAuth(this.paths.chatgptAuth)
      .canUsePlan()
      .catch(() => false);
  }

  /**
   * The model a session runs on, chosen as the terminal chooses it: the one named (`flags`), else the
   * resumed session's own, else the configured one, else the one usable provider's default.
   */
  async choose(flags: { model?: string; reasoning?: string } = {}, resuming?: string): Promise<Choice> {
    const deps: StartupDeps = {
      load: (given) => loadSettings(process.env, { flags: given, paths: this.paths }),
      signedIn: () => this.signedIn(),
      savedRoute: async () =>
        resuming !== undefined && flags.model === undefined
          ? savedRoute(this.paths.home, resuming)
          : undefined,
    };
    const startup = await resolveStartup(flags, deps, { interactive: false });
    if (startup.kind === "ready" && startup.settings.model)
      return { kind: "ready", settings: { ...startup.settings, model: startup.settings.model } };
    return {
      kind: "none",
      reason: startup.kind === "stop" ? startup.reason.trim() : "No model is set up yet.",
    };
  }

  /** A client of `model` for a request of the app's own (a session's title), keeping every known key out of what it says. */
  clientOf(model: ModelRoute): { client: ModelClient; sampling: Sampling } {
    const provider = providerOf(model);
    return {
      client: provider.client({ chatgptAuthPath: this.paths.chatgptAuth, secrets: this.keys }),
      // As the engine's own summaries ask: plain sampling, without thinking out loud.
      sampling: { ...provider.sampling.plain, thinking: false },
    };
  }

  /** What a session on `chosen` runs with: its engine, its window, and where it is copied. */
  async runsOn(chosen: Settings & { model: ModelRoute }): Promise<RunsOn> {
    const { model } = chosen;
    for (const key of chosen.keys) if (!this.keys.includes(key)) this.keys.push(key);
    const context = await resolveContextWindow(model, { chatgptAuthPath: this.paths.chatgptAuth });
    const build: EngineBuilder = (init) =>
      createEngine({
        model,
        limits: chosen.limits,
        ...(chosen.tauricKey ? { tauricKey: chosen.tauricKey } : {}),
        version: VERSION,
        contextWindow: context.window,
        modelLimits: {
          ...(context.input ? { input: context.input } : {}),
          ...(context.output ? { output: context.output } : {}),
        },
        dataDir: this.paths.home,
        chatgptAuthPath: this.paths.chatgptAuth,
        secrets: this.keys,
        // A person is there in the browser to answer the agent's questions.
        asks: true,
        ...(this.catalogNow ? { catalog: this.catalogNow } : {}),
        ...init,
      });
    const sync = chosen.sync && chosen.tauricKey ? this.syncTo(chosen.tauricKey, model) : undefined;
    return {
      model,
      route: routeOf(model),
      replayKey: modelReplayKey(model),
      build,
      ...(sync ? { sync } : {}),
      ...(context.notice ? { notice: context.notice } : {}),
    };
  }

  /** How a session on `model` is copied to the Tauric account of `key`, while sync stays on. */
  syncTo(key: string, model: ModelRoute): SyncSetup {
    return {
      remote: tauricSessions(key),
      metadata: { client: APP_NAME, version: VERSION, model: model.model },
      stillOn: async () => (await loadSettings(process.env, { paths: this.paths })).sync,
    };
  }

  /** Store a provider's key (or Tauric's), keeping it out of every error from now on. */
  async saveKey(name: CredentialName, key: string): Promise<void> {
    const value = key.trim();
    try {
      await saveCredential(name, value, this.paths);
    } catch (error) {
      // Said without the key, whatever the failure's own text holds.
      throw new Error(String(error instanceof Error ? error.message : error).replaceAll(value, "***"));
    }
    if (!this.keys.includes(value)) this.keys.push(value);
    await this.reload();
  }

  /** Make `route` the model new sessions use (written to config.json). */
  async saveModel(route: RouteName): Promise<void> {
    await saveModel(route, this.paths);
    await this.reload();
  }

  /** An OpenAI-compatible server (vLLM, Ollama, LM Studio) as the model from here on. */
  async saveServer(
    server: { baseURL: string; model: string; contextWindow?: number },
    key: string | undefined,
  ): Promise<void> {
    const value = key?.trim() || undefined;
    await saveServer(server, value, this.paths);
    if (value && !this.keys.includes(value)) this.keys.push(value);
    await this.reload();
  }

  async saveSync(on: boolean): Promise<void> {
    await saveSync(on, this.paths);
    await this.reload();
  }

  /** The providers that can answer now: those with a key or a server, and a ChatGPT plan when signed in. */
  async usableProviders(): Promise<ProviderId[]> {
    const signedIn = await this.signedIn();
    return [...(signedIn ? (["chatgpt"] as const) : []), ...this.settingsNow.connected];
  }
}
