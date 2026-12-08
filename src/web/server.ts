// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * `tradingagents web`: the app in a browser. A small HTTP server on this computer only (127.0.0.1)
 * serves the page and a JSON API over the same engine, sessions and settings the terminal uses, and
 * streams each question's events to the page as Server-Sent Events.
 *
 * Who may use it: the server answers only on the loopback address, only to a request whose Host names
 * it (no DNS rebinding), and only with the access token printed when it starts: opening the printed
 * address sets it as a cookie that no other site can send (SameSite=Strict). A request that changes
 * something must also come from the page's own origin. Keys can be saved through it, never read back.
 */
import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { CredentialName } from "../config/credentials.js";
import { CREDENTIAL_NAMES, type Paths } from "../config/index.js";
import {
  APP_NAME,
  APP_TITLE,
  errorText,
  MODES,
  type Mode,
  message,
  PROVIDER_IDS,
  type ProviderId,
  REASONING_LEVELS,
  type ReasoningLevel,
  VERSION,
} from "../contracts/index.js";
import { BUILT_IN, defaultOf, modelsOf, SessionError } from "../engine/index.js";
import { ASSETS } from "./assets.generated.js";
import type { CatalogInfo, Outgoing, ProviderInfo, StatusInfo } from "./protocol.js";
import { Runtime } from "./runtime.js";
import { WebSessions } from "./sessions.js";
import { Titles } from "./titles.js";

/** The port tried first; the next ones are tried when it is taken. */
export const DEFAULT_PORT = 3737;
const PORT_TRIES = 20;
/** The most a request body may hold: a question, a key, a setting. */
const BODY_MAX = 256 * 1024;
const COOKIE = "tradingagents_token";
/** A comment line sent while a question runs quietly, so proxies and browsers keep the stream open. */
const PING_MS = 20_000;

/** How people read each provider's name, and what connecting it takes. */
const PROVIDERS: Record<ProviderId, { label: string; connect: "key" | "signin" | "server"; note: string }> = {
  tauric: {
    label: "Tauric AI",
    connect: "key",
    note: "One key for the model and all market data (recommended)",
  },
  chatgpt: { label: "ChatGPT plan", connect: "signin", note: "Your ChatGPT subscription" },
  openai: { label: "OpenAI", connect: "key", note: "An OpenAI API key" },
  anthropic: { label: "Anthropic", connect: "key", note: "An Anthropic API key" },
  google: { label: "Google", connect: "key", note: "A Gemini API key from AI Studio" },
  deepseek: { label: "DeepSeek", connect: "key", note: "A DeepSeek API key" },
  openrouter: { label: "OpenRouter", connect: "key", note: "An OpenRouter API key" },
  "openai-compatible": {
    label: "Your own server",
    connect: "server",
    note: "vLLM, Ollama, LM Studio or any OpenAI-style server",
  },
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type WebOptions = { paths: Paths; port?: number; open?: boolean };

/** Serve the app until SIGINT or SIGTERM; returns the exit code. */
export async function runWeb({ paths, port = DEFAULT_PORT, open = true }: WebOptions): Promise<number> {
  const runtime = await Runtime.open(paths);
  const sessions = new WebSessions(runtime, await Titles.open(paths.home));
  const token = randomBytes(24).toString("hex");
  let origin = "";
  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      const status = error instanceof HttpError ? error.status : error instanceof SessionError ? 409 : 500;
      if (!response.headersSent) json(response, status, { error: errorText(error) });
      else response.end();
    });
  });

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", origin);
    const method = request.method ?? "GET";
    // A page loaded from another name for this address (DNS rebinding) is refused outright.
    if (request.headers.host !== new URL(origin).host)
      throw new HttpError(421, "This server answers only at the address it printed.");
    if (method === "GET" && url.pathname === "/" && url.searchParams.has("token")) {
      if (!same(url.searchParams.get("token") ?? "", token)) return page(response, 403, locked());
      response.writeHead(303, {
        "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/`,
        Location: "/",
        ...SECURITY_HEADERS,
      });
      return void response.end();
    }
    if (!same(cookie(request, COOKIE) ?? "", token)) {
      if (url.pathname.startsWith("/api/"))
        throw new HttpError(401, "Open the address the terminal printed.");
      return page(response, 401, locked());
    }
    if (method !== "GET" && request.headers.origin !== undefined && request.headers.origin !== origin)
      throw new HttpError(403, "Requests from other sites are refused.");

    if (method === "GET") {
      if (url.pathname === "/") return page(response, 200, ASSETS.html);
      if (url.pathname === "/app.js") return asset(response, "text/javascript", ASSETS.js);
      if (url.pathname === "/app.css") return asset(response, "text/css", ASSETS.css);
      if (url.pathname === "/logo-dark.svg") return asset(response, "image/svg+xml", ASSETS.logoDark);
      if (url.pathname === "/logo-light.svg") return asset(response, "image/svg+xml", ASSETS.logoLight);
    }
    if (!url.pathname.startsWith("/api/")) throw new HttpError(404, "Not found.");
    const parts = url.pathname.slice("/api/".length).split("/").map(decodeURIComponent);
    // settings/<name> names a setting; sessions/<id>[/<action>] names a session.
    const route =
      parts[0] === "settings"
        ? `${method} ${parts.join("/")}`
        : `${method} ${parts[0]}${parts.length > 2 ? `/:id/${parts[2]}` : parts.length > 1 ? "/:id" : ""}`;
    const id = parts[1] ?? "";

    switch (route) {
      case "GET status":
        return json(response, 200, await status(runtime));
      case "GET catalog":
        return json(response, 200, catalog(runtime));
      case "GET providers":
        return json(response, 200, await providers(runtime));
      case "GET sessions":
        return json(
          response,
          200,
          (await sessions.list()).map((each) => ({ ...each, updated: each.updated.toISOString() })),
        );
      case "POST sessions": {
        const open = await sessions.start();
        return json(response, 201, { id: open.id });
      }
      case "GET sessions/:id/events":
        return stream(request, response, sessions, id, Number(url.searchParams.get("after") ?? -1));
      case "POST sessions/:id/ask": {
        const body = await read(request);
        const question = text(body.question, "question").trim();
        if (!question) throw new HttpError(400, "The question is empty.");
        const mode = (MODES as readonly string[]).includes(String(body.mode)) ? (body.mode as Mode) : "auto";
        await sessions.ask(id, question, mode);
        return json(response, 202, { ok: true });
      }
      case "POST sessions/:id/stop":
        return json(response, 200, { stopped: sessions.stop(id) });
      case "DELETE sessions/:id":
        await sessions.delete(id);
        return json(response, 200, { ok: true });
      case "GET sessions/:id/export.md": {
        const markdown = await sessions.markdown(id);
        return download(response, "text/markdown; charset=utf-8", `tradingagents-${id}.md`, markdown);
      }
      case "GET sessions/:id/export.pdf": {
        const pdf = await sessions.pdf(id);
        if (!pdf) throw new HttpError(404, "There is no answer to export yet.");
        return download(response, "application/pdf", `tradingagents-${id}.pdf`, pdf);
      }
      case "POST settings/key": {
        const body = await read(request);
        const name = text(body.name, "name") as CredentialName;
        if (!CREDENTIAL_NAMES.includes(name)) throw new HttpError(400, `Unknown key: ${name}`);
        await runtime.saveKey(name, text(body.key, "key"));
        // A Tauric key brings data and sync; a provider's key may be the one the model uses.
        if (!runtime.settings.model) await chooseDefault(runtime, name);
        await sessions.switchAll();
        return json(response, 200, await status(runtime));
      }
      case "POST settings/model": {
        const body = await read(request);
        const provider = text(body.provider, "provider") as ProviderId;
        if (!PROVIDER_IDS.includes(provider)) throw new HttpError(400, `Unknown provider: ${provider}`);
        const model = text(body.model, "model");
        const reasoning = body.reasoning === undefined ? undefined : text(body.reasoning, "reasoning");
        if (
          reasoning !== undefined &&
          reasoning !== "provider-default" &&
          !REASONING_LEVELS.includes(reasoning as never)
        )
          throw new HttpError(400, `Unknown reasoning level: ${reasoning}`);
        // Checked before it is saved: a model that cannot be used now is refused and nothing changes.
        const choice = await runtime.choose({
          model: `${provider}/${model}`,
          ...(reasoning ? { reasoning } : {}),
        });
        if (choice.kind !== "ready") throw new HttpError(400, choice.reason);
        await runtime.saveModel({
          provider,
          model,
          ...(provider === "openai-compatible"
            ? {}
            : { reasoning: (reasoning ?? "provider-default") as ReasoningLevel }),
        });
        await sessions.switchAll();
        return json(response, 200, await status(runtime));
      }
      case "POST settings/server": {
        const body = await read(request);
        const key = body.key === undefined || body.key === "" ? undefined : text(body.key, "key");
        const window = body.contextWindow;
        // A number the page could not read arrives as null (JSON has no NaN): refuse it, don't drop it.
        if (window !== undefined && typeof window !== "number") {
          throw new HttpError(400, message("config.badContextWindow"));
        }
        await runtime.saveServer(
          {
            baseURL: text(body.baseURL, "baseURL"),
            model: text(body.model, "model"),
            ...(typeof window === "number" ? { contextWindow: window } : {}),
          },
          key,
        );
        await sessions.switchAll();
        return json(response, 200, await status(runtime));
      }
      case "POST settings/sync": {
        const body = await read(request);
        const on = body.on === true;
        if (on && !runtime.settings.tauricKey) throw new HttpError(400, "Sync needs a Tauric API key.");
        await runtime.saveSync(on);
        if (on) sessions.syncAll();
        return json(response, 200, await status(runtime));
      }
      default:
        throw new HttpError(404, "Not found.");
    }
  }

  const listening = await listen(server, port);
  origin = `http://127.0.0.1:${listening}`;
  const address = `${origin}/?token=${token}`;
  process.stdout.write(
    `${APP_TITLE} ${VERSION} is running in your browser at:\n\n  ${address}\n\n` +
      "Only this computer can reach it. Keep the address private: it lets the holder use your keys.\n" +
      "Press Ctrl+C to stop.\n",
  );
  if (open) openBrowser(address);

  await new Promise<void>((resolve) => {
    const stop = () => resolve();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  process.stdout.write("\nStopping: running questions are stopped and every session is saved.\n");
  await sessions.closeAll();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return 0;
}

/** What the header and the setup show: the model, the data, sync and what is not set up yet. */
async function status(runtime: Runtime): Promise<StatusInfo> {
  const choice = await runtime.choose();
  const { settings } = runtime;
  const model = choice.kind === "ready" ? choice.settings.model : undefined;
  return {
    app: APP_NAME,
    title: APP_TITLE,
    version: VERSION,
    ready: choice.kind === "ready",
    ...(choice.kind === "none" ? { reason: choice.reason } : {}),
    ...(model
      ? {
          model: {
            provider: model.provider,
            id: model.model,
            label: `${model.provider}/${model.model}`,
            ...("reasoning" in model && model.reasoning ? { reasoning: model.reasoning } : {}),
          },
        }
      : {}),
    data: settings.tauricKey ? "tauric" : "limited",
    sync: settings.sync,
    usable: await runtime.usableProviders(),
    problems: settings.problems,
  };
}

/** The agents and skills a session may use, built-in first. */
function catalog(runtime: Runtime): CatalogInfo {
  const { agents = [], skills = [] } = runtime.catalog ?? {};
  return {
    agents: agents.map((agent) => ({
      name: agent.name,
      label: agent.label,
      description: agent.description,
      tools: agent.tools,
      builtIn: agent.source === BUILT_IN,
    })),
    skills: skills.map((skill) => ({
      name: skill.name,
      description: skill.description,
      group: skill.metadata?.group ?? "Your skills",
      builtIn: skill.source === BUILT_IN,
    })),
  };
}

/** Every provider, whether it is connected, and the models it offers. */
async function providers(runtime: Runtime): Promise<ProviderInfo[]> {
  const usable = await runtime.usableProviders();
  return PROVIDER_IDS.map((id) => {
    const fallback = defaultOf(id)?.slice(id.length + 1);
    return {
      id,
      ...PROVIDERS[id],
      connected: usable.includes(id),
      ...(fallback ? { default: fallback } : {}),
      models: modelsOf(id),
    };
  });
}

/** With no model set, a provider's key just saved makes its default model the one used. */
async function chooseDefault(runtime: Runtime, name: CredentialName): Promise<void> {
  if (name === "model" || !PROVIDER_IDS.includes(name as ProviderId)) return;
  const model = defaultOf(name as ProviderId)?.slice(name.length + 1);
  if (model) await runtime.saveModel({ provider: name as ProviderId, model, reasoning: "provider-default" });
}

/** Follow a session as Server-Sent Events until the page goes away. */
async function stream(
  request: IncomingMessage,
  response: ServerResponse,
  sessions: WebSessions,
  id: string,
  after: number,
): Promise<void> {
  // Opened before the stream starts, so a session that cannot be opened is an ordinary error.
  await sessions.get(id);
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    ...SECURITY_HEADERS,
  });
  const send = (message: Outgoing) => response.write(`data: ${JSON.stringify(message)}\n\n`);
  const unfollow = await sessions.follow(id, Number.isFinite(after) ? after : -1, send);
  const ping = setInterval(() => response.write(": ping\n\n"), PING_MS);
  request.on("close", () => {
    clearInterval(ping);
    unfollow();
  });
}

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(JSON.stringify(value));
}

function page(response: ServerResponse, status: number, html: string): void {
  response.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(html);
}

function asset(response: ServerResponse, type: string, body: string): void {
  response.writeHead(200, {
    "Content-Type": `${type}; charset=utf-8`,
    "Cache-Control": "no-cache",
    ...SECURITY_HEADERS,
  });
  response.end(body);
}

function download(response: ServerResponse, type: string, name: string, body: string | Uint8Array): void {
  response.writeHead(200, {
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
  });
  response.end(body);
}

/** The page shown without the access token. */
function locked(): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${APP_TITLE}</title></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1rem;line-height:1.5">
<h1>${APP_TITLE}</h1><p>Open the full address that <code>${APP_NAME} web</code> printed in your terminal.
It holds the access token for this computer.</p></body></html>`;
}

/** A JSON object from the request body, refused when it is too large or not JSON. */
async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (!String(request.headers["content-type"] ?? "").startsWith("application/json"))
    throw new HttpError(415, "Send JSON.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > BODY_MAX) throw new HttpError(413, "The request is too large.");
    chunks.push(chunk as Buffer);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    if (typeof value === "object" && value !== null && !Array.isArray(value))
      return value as Record<string, unknown>;
  } catch {
    // Said below.
  }
  throw new HttpError(400, "The request is not a JSON object.");
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string") throw new HttpError(400, `${field} must be text.`);
  return value;
}

function cookie(request: IncomingMessage, name: string): string | undefined {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

/** Whether two tokens are the same, in time that does not depend on where they differ. */
function same(given: string, token: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Listen on the loopback address at `port`, or the next free one; returns the port. */
async function listen(server: Server, port: number): Promise<number> {
  for (let attempt = 0; attempt < PORT_TRIES; attempt++) {
    const trying = port + attempt;
    const ok = await new Promise<boolean>((resolve, reject) => {
      const onError = (error: NodeJS.ErrnoException) => {
        server.off("listening", onListening);
        if (error.code === "EADDRINUSE") resolve(false);
        else reject(error);
      };
      const onListening = () => {
        server.off("error", onError);
        resolve(true);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(trying, "127.0.0.1");
    });
    if (ok) return trying;
  }
  throw new Error(`Ports ${port} to ${port + PORT_TRIES - 1} are all taken. Choose one with --port.`);
}

/** Open `address` in the default browser, if this computer has one; best effort. */
function openBrowser(address: string): void {
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", address]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", "", address]
        : ["xdg-open", address];
  try {
    const child = spawn(command as string, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    // No browser here: the printed address is enough.
  }
}
