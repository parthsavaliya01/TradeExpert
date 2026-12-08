# TradeExpert: Project Overview

A guide to how this project is built: what it is, how to run it, the technology it uses, where data comes from and
where it is stored, and how a question becomes an answer. Read it top to bottom once, then use it as a map when you
open the code.

> **What this describes:** TradeExpert, which is [TradingAgents](https://github.com/TauricResearch/TradingAgents)
> **1.0.1** by Tauric Research (released 2026-11-25) with this repository's additions: the browser app, support for
> Indian and other non-US listings, and stricter accuracy rules in the prompts. The program and its command are
> still called `tradingagents`. License: Apache-2.0. Last updated: 2026-12-08.

---

## 1. What the project is

TradingAgents is a **finance research assistant** that runs **in the terminal** (`tradingagents`) or **in your
browser** (`tradingagents web`). You type a question such as
"Is NVIDIA overvalued?" or "Compare AAPL and MSFT over the last year". An AI agent then:

1. plans the research,
2. fetches market data (prices, financial statements, SEC filings, news, economic series),
3. computes figures (returns, risk, correlations, technical indicators, DCF valuations),
4. may hand parts of the work to **specialist sub-agents** (Equity, Macro, Quant, Risk),
5. writes an answer where **every number is cited** to the data it came from.

It **researches and answers. It does not place trades**: there is no broker connection and no order code.

It is based on the paper _TradingAgents: Multi-agents LLM financial trading framework_ (arXiv:2412.20138).

---

## 2. Quick answers

### How do I run it?

From the repository folder, with Node.js 22 or later:

```bash
npm ci              # once, and after dependencies change
npm run build       # after every change or git pull
npm run web         # build and open the browser app (Ctrl+C in its terminal stops it)
```

`node dist/cli/main.js web` starts the browser app without building, and `node dist/cli/main.js` the terminal
chat. On the first start the page asks for a model and its key. The [README](../README.md#run-it-from-this-repository)
has every step and a troubleshooting table; section 9 lists all commands, section 11 the developer commands.

### Which backend does it use?

There is **no hosted backend**: no Express, Fastify, Django or similar, and no API that you deploy somewhere.
TradingAgents is a **command-line application** written in **TypeScript**, running on **Node.js 22 or later**. For
releases it is compiled with **Bun** into one executable file.

The browser app is served by the **same program**: `tradingagents web` starts a small HTTP server built on Node's
own `node:http` module (no framework) on `127.0.0.1`, on your computer only. It runs the same engine as the
terminal, in the same process (see section 10).

The work a backend would normally do happens in two places:

| Where                            | What it does                                                                                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inside the CLI process**       | The agent loop, tool calls, all calculations (risk, indicators, DCF, portfolio optimization), session storage, and the local web server for the browser app |
| **External cloud APIs it calls** | Market data, AI models and optional cloud sync of sessions (see the table below)                                                                            |

External services the CLI talks to:

| Service                           | Address                                                                                       | Used for                                                                                     | Code                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------ |
| **Tauric Data API** (main source) | `https://api.tauric.ai/v1/...`                                                                | Quotes, price history, statements, filings, news, profiles, ownership, macro series, markets | `src/data/tauric/client.ts`, `provider.ts` |
| **Tauric Applications API**       | `https://api.tauric.ai/v1/applications/`                                                      | Your account, and cloud copies of sessions (sync)                                            | `src/data/tauric/applications.ts`          |
| **Tauric AI model**               | `https://api.tauric.ai/v1`                                                                    | Tauric's own hosted LLM (OpenAI-style API)                                                   | `src/models/hosted.ts`                     |
| **Yahoo Finance**                 | through the `yahoo-finance2` package                                                          | Fallback for quotes and daily price history only                                             | `src/data/yahoo/provider.ts`               |
| **Polymarket Gamma API**          | `https://gamma-api.polymarket.com`                                                            | Prediction-market odds (no key needed)                                                       | `src/data/polymarket/client.ts`            |
| **LLM providers**                 | OpenAI, Anthropic, Google, DeepSeek, OpenRouter, ChatGPT plan, or your own vLLM/Ollama server | The AI model that does the thinking                                                          | `src/models/`                              |
| **GitHub Releases API**           | `https://api.github.com/repos/TauricResearch/TradingAgents/releases/latest`                   | Checking for and downloading updates                                                         | `src/cli/updates.ts`, `self-update.ts`     |

The app opens an HTTP server in only two cases, both on `127.0.0.1` so no other computer can reach them:

- `tradingagents web`, for the browser app, until you press Ctrl+C (`src/web/server.ts`);
- "Sign in with ChatGPT", for a moment, to receive the login redirect (`src/models/chatgpt-auth.ts`).

### Which database does it use?

**None.** No SQLite, PostgreSQL, MySQL, MongoDB, Redis or ORM.

Everything is stored as **plain files on your computer**, in `~/.tauric/tradingagents/`:

- **JSON files** for settings and keys (`config.json`, `credentials.json`), replaced atomically on each write.
- **JSON Lines (`.jsonl`) files** for sessions, memory and question history. These are **append-only logs**: one
  JSON value per line, never edited in place.
- **Lock files** so two running copies do not write the same session at once.

The storage code is small and lives in `src/store/` (see section 7). The only "remote storage" is the optional
**sync**, which copies session files to your Tauric account through the Tauric Applications API.

---

## 3. Technology stack

| Area            | Technology                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Language        | TypeScript (strict mode), ES modules                                                                                                      |
| Runtime         | Node.js ≥ 22 (development); Bun (to build the single-file executable)                                                                     |
| Terminal UI     | **Ink** (React for the terminal) + **React 19**                                                                                           |
| Browser UI      | **React 19** + `react-dom`, plain CSS (dark and light themes), bundled by **Bun** into the program                                        |
| Web server      | Node's built-in `node:http`; live updates by **Server-Sent Events** (no WebSocket library)                                                |
| AI model access | **Vercel AI SDK** (`ai`) with `@ai-sdk/openai`, `/anthropic`, `/google`, `/deepseek`, `/openai-compatible`, `@openrouter/ai-sdk-provider` |
| Market data     | `openapi-fetch` (typed client for the Tauric API), `yahoo-finance2`, plain `fetch` for Polymarket                                         |
| Validation      | **Zod** (tool inputs, settings), **Ajv** (checks every Tauric API response against its OpenAPI schema)                                    |
| Markdown        | `marked` (renders the model's answer in the terminal, the browser and reports)                                                            |
| PDF reports     | `pdfkit` (with embedded fonts Encode Sans Expanded and JetBrains Mono)                                                                    |
| Other           | `yaml` (skill files), `uuid` (v7 ids), `semver` (updates), `chalk`, `wrap-ansi`, `string-width`                                           |
| Lint and format | **Biome**                                                                                                                                 |
| CI/CD           | GitHub Actions (build, release, npm publish, docs site)                                                                                   |

Main files: `package.json` (dependencies and scripts), `tsconfig.json` (compiler settings), `biome.json` (lint).

---

## 4. Folder structure

```text
TradingAgents/
├── src/                    All application source code (TypeScript)
│   ├── cli/                The command line and the terminal UI (Ink/React)
│   │   ├── main.tsx        ENTRY POINT: parses arguments, picks the command
│   │   ├── ChatApp.tsx     The interactive chat screen
│   │   ├── setup/          First-run setup, /login, /model flows
│   │   ├── form/           Pickers, text fields, questions shown in place of the input
│   │   └── report/         PDF report export (pdfkit)
│   ├── headless/           `tradingagents -p "question"`: answer without a UI (text or JSON events)
│   ├── web/                `tradingagents web`: the local server for the browser app
│   │   ├── server.ts       HTTP routes, the access token, security headers, opening the browser
│   │   ├── runtime.ts      Settings, keys and model choice for the app (like the terminal's setup)
│   │   ├── sessions.ts     Open sessions, live event streams, asking, stopping, export
│   │   ├── titles.ts       Short session titles: the model names a session after its first answer
│   │   ├── protocol.ts     The JSON types the server and the page share
│   │   └── assets.generated.ts  The built page, embedded (git-ignored)
│   ├── engine/             The core: sessions, turns, sub-agents, memory, sync, compaction
│   ├── agents/             The agent loop, prompts, loading agent/skill Markdown files
│   ├── tools/              Every tool the AI can call (quote, statements, dcf, ...)
│   ├── compute/            Pure maths: risk, indicators, correlation, optimization, valuation
│   ├── data/               Data providers and the router that chooses between them
│   │   ├── tauric/         Tauric API client + OpenAPI schemas
│   │   ├── yahoo/          Yahoo Finance fallback
│   │   └── polymarket/     Prediction markets
│   ├── models/             LLM providers (hosted APIs, ChatGPT sign-in, OpenAI-compatible servers)
│   ├── config/             Paths, settings, environment variables, stored keys, limits
│   ├── store/              File storage: append-only logs, private files, locks
│   └── contracts/          Shared types: events, messages, limits, citations, dates
├── web/                    The browser app's page (React), bundled by scripts/web.ts
│   ├── index.html          The page shell
│   └── src/                App.tsx, components/, the transcript reducer, Markdown, styles.css
├── specs/                  Built-in agents and skills, written as Markdown
│   ├── agents/             equity.md, macro.md, quant.md, risk.md
│   └── skills/             16 research methods (dcf-valuation, earnings-review, ...)
├── docs/                   User documentation (install, usage, models, configuration, this file)
├── scripts/                Build, release, npm packaging, installer, smoke test
├── .github/                CI workflows, issue templates, docs-site builder
├── assets/                 Logos, demo GIF, architecture figure (taxonomy.svg), browser app screenshot
├── dist/                   Compiled JavaScript (generated by `npm run build`, git-ignored)
└── dist-bin/               Single-file executable (generated by `npm run compile`, git-ignored)
```

Files ending in `.generated.ts` / `.generated.json` are produced by tools and must not be edited by hand:

| File                                               | Generated from                                      |
| -------------------------------------------------- | --------------------------------------------------- |
| `src/agents/builtin.generated.ts`                  | the Markdown in `specs/`                            |
| `src/data/tauric/schema.generated.ts`              | `src/data/tauric/openapi.json` (openapi-typescript) |
| `src/data/tauric/applications.schema.generated.ts` | `applications.openapi.json`                         |
| `src/models/catalog.generated.json`                | a pinned snapshot of models.dev (model facts)       |
| `src/cli/changelog.generated.ts`                   | `CHANGELOG.md`                                      |
| `src/cli/report/fonts.generated.json`              | the embedded PDF fonts                              |
| `src/web/assets.generated.ts`                      | the browser app in `web/` (`npm run build:web`)     |

---

## 5. Architecture

### 5.1 Layers

```mermaid
flowchart TD
    User([You in the terminal]) --> CLI
    Browser([You in the browser]) -->|HTTP + live events| Web

    subgraph CLI["cli/ and headless/  (user interface)"]
        Main[main.tsx: argument parsing] --> Chat[ChatApp.tsx: interactive UI]
        Main --> Headless[headless/run.ts: -p and --json]
        Main --> WebStart[tradingagents web]
    end

    WebStart --> Web
    subgraph Web["web/  (browser app server)"]
        Server[server.ts: routes, token] --> WebSessions[sessions.ts: ask, stream, stop]
    end

    CLI --> Engine
    Web --> Engine

    subgraph Engine["engine/  (core)"]
        Session[session.ts: save/resume] --- Eng[engine.ts: one turn per question]
        Eng --> Deleg[delegation.ts: run_agent, use_skill, update_plan, ask_user]
        Eng --- Memory[memory.ts: notes and decisions]
        Session --- Sync[sync.ts: copy to Tauric account]
    end

    Eng --> Loop[agents/loop.ts: model step, tool calls, repeat]
    Deleg --> Loop
    Loop --> Models[models/: LLM providers via Vercel AI SDK]
    Loop --> Tools[tools/: data and compute tools]
    Tools --> Compute[compute/: pure maths]
    Tools --> Router[data/router.ts]
    Router --> Tauric[(Tauric API)]
    Router --> Yahoo[(Yahoo Finance)]
    Router --> Poly[(Polymarket)]
    Session --> Files[(Local files<br/>~/.tauric/tradingagents)]
    Memory --> Files
```

Each layer only talks to the one below it. The `contracts/` folder holds the shared types every layer uses.

### 5.2 What happens when you ask a question

```mermaid
sequenceDiagram
    participant U as You
    participant UI as Terminal UI
    participant E as Engine
    participant M as Main agent loop
    participant LLM as AI model
    participant T as Tools
    participant S as Sub-agent (e.g. Equity)
    participant F as Session file

    U->>UI: type question, press Enter
    UI->>E: ask(question)
    E->>F: append "question.asked"
    E->>M: run main agent
    loop until answered or a limit is hit
        M->>LLM: messages + tool list
        LLM-->>M: text and/or tool calls
        M->>T: run tool (e.g. price_history AAPL 1y)
        T-->>M: result, recorded as evidence id e7
        opt deeper research
            M->>S: run_agent(equity, brief)
            S->>LLM: its own loop with its own tools
            S-->>M: report with its sources
        end
    end
    M-->>E: final answer citing [e7], [e12]
    E->>F: append events and a commit entry
    E-->>UI: events stream (citations renumbered [1], [2])
    UI-->>U: answer + numbered sources list
```

Key ideas:

- **One model request = one step.** The model never runs tools itself. The loop (`src/agents/loop.ts`) reads the
  model's tool calls, runs them, and sends the results back for the next step.
- **Evidence ids.** Every tool result is stored under an id (`e1`, `e2`, ...) in an evidence store
  (`src/tools/evidence-store.ts`). The model cites these ids, and the UI turns them into `[1]`, `[2]` with a
  sources list (`src/contracts/citations.ts`).
- **References instead of copying.** Compute tools take `{"ref": "e7", "path": "closes"}` to use a previous result
  directly, so the model never re-types numbers (`src/tools/references.ts`).
- **Events.** The engine emits typed events (`turn.started`, `tool.called`, `agent.completed`, `turn.completed`,
  ...; full list in `src/contracts/events.ts`). The terminal UI, the browser app, the `--json` output and the
  session file all read the same events.
- **Limits.** By default the main agent may take 30 steps; each sub-agent has its own step count. Time and token
  limits are optional (`--limit question.time=20m`). When a limit is hit, the loop stops working and asks the model
  for one last answer from what it has.
- **Context management.** If a conversation gets too long, old tool results are cut to a pointer to their id
  (`src/agents/budget.ts`), and old turns are summarized (`src/engine/compaction.ts`).

---

## 6. The main modules in detail

### 6.1 `cli/`: command line and terminal UI

- `main.tsx` is the entry point (`bin` in `package.json` points to `dist/cli/main.js`). It parses arguments and
  runs a subcommand (`key`, `sessions`, `sync`, `update`, `login`, `logout`), a one-off question (`-p`), or the
  interactive chat.
- `ChatApp.tsx`, `Transcript.tsx`, `Composer.tsx`, `Footer.tsx`, `Status.tsx` draw the chat with Ink.
  `transcript-state.ts` turns engine events into what the screen shows, as pure state so it can be tested.
- `commands.ts` defines slash commands (`/help`, `/model`, `/resume`, `/export`, `/copy`, ...).
- `setup/` is the first-run wizard: choose a provider, enter a key, choose a model.
- `report/` builds the PDF report for `/export pdf`.
- `self-update.ts` and `updates.ts` check GitHub for a new release and replace the executable safely.

### 6.2 `engine/`: the core

| File            | Responsibility                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------ |
| `factory.ts`    | Builds an engine from settings: the model client, data providers, tools, agents, skills          |
| `engine.ts`     | Runs one question (a "turn") and emits events                                                    |
| `session.ts`    | Saves each session to an append-only file and rebuilds it on resume                              |
| `delegation.ts` | The tools the main agent gets for teamwork: `run_agent`, `use_skill`, `update_plan`, `ask_user`  |
| `memory.ts`     | Long-term memory across sessions: `save_note`, `record_decision`, `recall_memory`                |
| `settlement.ts` | After a recorded decision, checks how the stock moved against a benchmark over the next sessions |
| `compaction.ts` | Summarizes older turns when the conversation gets too long                                       |
| `sync.ts`       | Copies session files to your Tauric account (only when sync is on)                               |
| `restore.ts`    | Downloads a session from your Tauric account that is not on this computer                        |
| `calendar.ts`   | Writes out the dates and weekdays a question is about, so the model does not guess them          |

### 6.3 `agents/`: the agent loop and agent files

- `loop.ts`: the loop every agent (main or sub-agent) runs: call the model, run tool calls, repeat.
- `prompts.ts`: the fixed instructions the model is given. Among them, the rules that keep answers accurate:
  cite every figure to the result it came from, say what is missing, never give a figure from memory as current,
  say that a non-US listing's fundamentals are missing rather than recalling them, and name each price's currency.
- `catalog.ts`: loads built-in agents and skills, plus your own from `~/.tauric/tradingagents/agents/` and
  `skills/`.
- `agent-file.ts`, `skill-file.ts`: parse agent and skill Markdown files (front matter + instructions).
- `recovery.ts`: retries a model call that failed for a temporary reason, or shrinks a context that did not fit.

### 6.4 `tools/`: what the AI can call

**Data tools** (fetch data; defined in `src/tools/catalog.ts`):

| Tool                            | Gives                                                   | Source             |
| ------------------------------- | ------------------------------------------------------- | ------------------ |
| `quote`                         | latest price of one or more listings                    | Tauric, then Yahoo |
| `price_history`                 | daily price bars (up to several years)                  | Tauric, then Yahoo |
| `statements`                    | income statement, balance sheet, cash flow              | Tauric (SEC data)  |
| `filings`, `filing_section`     | SEC filings (10-K, 10-Q) and their sections             | Tauric             |
| `news`, `article`               | news search and full articles                           | Tauric             |
| `profile`, `estimates`, `comps` | company profile, analyst estimates, peer multiples      | Tauric             |
| `ownership`                     | insider transactions, institutional holders             | Tauric             |
| `corporate_actions`             | splits and dividends                                    | Tauric             |
| `technicals`                    | indicators at the latest session                        | Tauric             |
| `macro_series`                  | CPI, unemployment, rates, GDP and other series          | Tauric             |
| `find_instrument`               | look up a ticker or instrument key                      | Tauric             |
| `markets`                       | today's market overview (indices, sectors, movers, ...) | Tauric             |
| `screen`                        | rank a sector's companies by a statement line           | Tauric             |
| `tauric_view`                   | Tauric's own written research (an opinion, not data)    | Tauric             |
| `prediction_markets`            | live odds on events                                     | Polymarket         |

**Compute tools** (pure maths over data already fetched; no network):

| Tool                   | Computes                                                              | Code                     |
| ---------------------- | --------------------------------------------------------------------- | ------------------------ |
| `calc`                 | arithmetic and statistics expressions (safe parser, nothing executed) | `compute/expression.ts`  |
| `correlation`          | Pearson correlation of returns or levels                              | `compute/correlation.ts` |
| `returns_risk`, `beta` | returns, volatility, drawdowns, VaR, Sharpe, Sortino, beta            | `compute/risk.ts`        |
| `portfolio_risk`       | risk of a weighted portfolio                                          | `compute/portfolio.ts`   |
| `optimize_portfolio`   | min-variance, max-Sharpe, risk-parity weights, efficient frontier     | `compute/optimize.ts`    |
| `indicators`           | technical indicators over time (TA-Lib conventions)                   | `compute/indicators.ts`  |
| `dcf`                  | discounted cash flow valuation                                        | `compute/valuation.ts`   |

**Session tools**: `evidence` (read a recorded result again), memory tools (`save_note`, `record_decision`,
`recall_memory`) and the delegation tools above.

Every tool's input is checked against a Zod schema before it runs (`src/tools/registry.ts`).

### 6.5 `data/`: providers and routing

`src/data/routes.ts` is the single table that says which provider answers which kind of request, in order:

```ts
quotes:            ["tauric", "yahoo"]
priceHistory:      ["tauric", "yahoo"]
statements, filings, news, profiles, ownership, corporateActions,
technicals, macroSeries, instruments, syntheses, crossSections, markets: ["tauric"]
predictionMarkets: ["polymarket"]
```

`src/data/router.ts` tries the first provider; it moves to the next only when the first could not answer for a
technical reason (not configured, unreachable, out of quota, key refused). Each answer says which provider gave it.

The Tauric client is typed from `openapi.json` and every JSON response is validated against that schema before it
is used (`src/data/tauric/transport.ts`). The API key is sent only as a `Bearer` header and never appears in errors.

Without a Tauric API key, only Yahoo (quotes and price history) and Polymarket work.

Listings outside the US are named `MIC:SYMBOL`, such as `XNSE:RELIANCE` (India's NSE) or `XBOM:RELIANCE` (BSE).
The tools also accept how people usually write them, `RELIANCE.NS` or `NSE:RELIANCE`, and turn them into that form
(`listingKey` in `src/data/instrument-key.ts`). Yahoo serves their prices and history, in the listing's currency;
statements, filings, estimates and ownership are for US-listed companies only.

### 6.6 `models/`: AI providers

| Provider             | How it connects                                                 | Default model                 |
| -------------------- | --------------------------------------------------------------- | ----------------------------- |
| Tauric (recommended) | Tauric API key (same key as the data)                           | `tauric`                      |
| ChatGPT plan         | `tradingagents login chatgpt` (OAuth with PKCE, local redirect) | `gpt-6.2-sol`                 |
| OpenAI               | `OPENAI_API_KEY`                                                | `gpt-6.2-sol`                 |
| Anthropic            | `ANTHROPIC_API_KEY`                                             | `claude-sonnet-5-5`           |
| Google               | `GEMINI_API_KEY`                                                | `gemini-4-argon`              |
| DeepSeek             | `DEEPSEEK_API_KEY`                                              | `deepseek-v4-pro`             |
| OpenRouter           | `OPENROUTER_API_KEY`                                            | `anthropic/claude-sonnet-5.5` |
| OpenAI-compatible    | your server's address (vLLM, Ollama, LM Studio)                 | the model you name            |

- `ai-sdk.ts` wraps the Vercel AI SDK. Tools are declared **without** an execute function, so the SDK returns tool
  calls and the project's own loop decides what to do.
- `providers.ts` is the one registry of how to build each provider's client.
- `catalog.ts` lists the offered models per provider; their facts (context window, limits) come from
  `catalog.generated.json`.
- `scrub.ts` makes sure an API key never appears in an error message.

### 6.7 `config/`: settings

Settings are read in this order, the first one found wins: **command-line flag → environment variable →
`config.json`**.

Important environment variables (full list in [configuration.md](configuration.md)):

| Variable                        | Sets                                           |
| ------------------------------- | ---------------------------------------------- |
| `TAURIC_API_KEY`                | Tauric key (data and Tauric model)             |
| `TRADINGAGENTS_MODEL`           | model as `provider/id`                         |
| `TRADINGAGENTS_BASE_URL`        | address of an OpenAI-compatible server         |
| `TRADINGAGENTS_HOME`            | moves the whole data directory (absolute path) |
| `TRADINGAGENTS_SYNC`            | `on` / `off`                                   |
| `TRADINGAGENTS_NO_UPDATE_CHECK` | turns off the update check                     |

---

## 7. Data storage (instead of a database)

### 7.1 The data directory

Everything lives in `~/.tauric/tradingagents/` (or `$TRADINGAGENTS_HOME`):

```text
~/.tauric/tradingagents/
├── config.json            model, reasoning level, providers, limits, sync on/off
├── credentials.json       stored API keys            (owner-only, mode 600)
├── chatgpt-auth.json      ChatGPT sign-in tokens      (owner-only, mode 600)
├── history.jsonl          your last questions, for Up/Down and Ctrl+R (never synced)
├── web-titles.json        the browser app's short session titles (owner-only)
├── state.json             which version's "what's new" was shown
├── update-check.json      result of the last update check
├── update.lock            held while `tradingagents update` runs
├── agents/                your own agents:  <name>.md
├── skills/                your own skills:  <name>/SKILL.md
├── sessions/
│   ├── <session-id>.jsonl   one file per session (append-only log of events + commits)
│   ├── <session-id>.lock    held by the process that has the session open
│   ├── <session-id>.local/  large results kept only on this computer (<evidence-id>.json)
│   └── deleting.json        deletions still to send to the Tauric account
└── memory/
    ├── notes.jsonl          notes about you (save_note)
    └── decisions.jsonl      recorded decisions, their outcomes and lessons
```

Skills shared with other AI tools are also read from `~/.agents/skills/`.

### 7.2 How the storage layer works (`src/store/`)

| File              | What it provides                                                                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `log.ts`          | **Append-only JSONL logs.** One JSON value per line, written whole, never edited. If a crash leaves a half-written last line, it is cut off the next time the file is opened. Any other broken line is reported as damage, not guessed at.     |
| `private-file.ts` | **Private files.** Owner-only permissions (600 files, 700 folders), symlinks refused, and **atomic writes**: write to a temp file, `fsync`, then rename over the old one, so a crash leaves either the old or the new file, never half of one. |
| `lock.ts`         | **Lock files.** Stop two processes from writing the same session. A lock left by a crashed process is detected (dead PID, or reused PID with a different start time) and safely removed.                                                       |

### 7.3 How a session file is used

- While a question runs, its events are appended to `sessions/<id>.jsonl`.
- When a turn ends, a **commit** entry is appended that records how the conversation changed.
- **Resume** rebuilds the conversation from the commits only, so a turn that crashed is shown but not continued.
- Session ids are UUID v7 (time-ordered), so files list naturally newest-first.

### 7.4 Cloud sync (optional)

With a Tauric API key and `tradingagents sync on`, the session file's bytes are appended to your Tauric account
after each commit (`src/engine/sync.ts`). Sync is **off by default**. If the cloud copy differs from the local one,
sync pauses for that session rather than merging. Only Tauric's own data is copied in full; results from other
sources are copied as the text the model read.

---

## 8. Built-in agents and skills

### 8.1 Agents (`specs/agents/*.md`)

The main agent can brief these specialists with `run_agent`. Each runs its own loop, in its own context, with only
the tools listed, and reports back with sources. Several can run at once.

| Agent  | Label           | Steps | Data tools                                                                                                                              |
| ------ | --------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| equity | Equity Research | 15    | quote, profile, estimates, comps, statements, filings, filing_section, ownership, corporate_actions, screen, news, article, tauric_view |
| macro  | Macro Strategy  | 12    | macro_series, markets, prediction_markets, quote, price_history, news, article                                                          |
| quant  | Quant Research  | 12    | quote, price_history, technicals, screen, news, ownership                                                                               |
| risk   | Risk Analysis   | 12    | quote, price_history, statements, estimates, filings, filing_section, news                                                              |

Every agent also gets all compute tools.

An agent file is Markdown with settings between `---` lines:

```markdown
---

name: charts
label: Chart reader
description: How one stock has traded: trend, moving averages and momentum.
tools: [quote, price_history, technicals]
steps: 8
---

You are a chart reader. ...
```

Put your own in `~/.tauric/tradingagents/agents/<name>.md`. A file with the same name as a built-in one replaces it.

### 8.2 Skills (`specs/skills/<name>/SKILL.md`)

A skill is a written research method the main agent loads with `use_skill`. It follows the open
**Agent Skills** standard (YAML front matter with `name` and `description`, then Markdown).

| Group     | Skills                                                                                 |
| --------- | -------------------------------------------------------------------------------------- |
| Companies | full-analysis, company-snapshot, earnings-preview, earnings-review, filing-review      |
| Valuation | dcf-valuation, relative-valuation, scenario-analysis                                   |
| Markets   | market-brief, macro-outlook, sector-review, performance-comparison, technical-analysis |
| Risk      | risk-assessment, portfolio-review, thesis-review                                       |

Skills are looked up in this order (first match wins): `~/.tauric/tradingagents/skills/`, then
`~/.agents/skills/`, then the built-in ones.

---

## 9. Using the app

### 9.1 Run it

From a source checkout, `tradingagents` below means `node dist/cli/main.js` (or `tradingagents` itself after
`npm link`).

```bash
tradingagents                                   # interactive chat in the terminal
tradingagents web                               # the same chat in your browser
tradingagents -p "Compare AAPL and MSFT"        # one question, print the answer
tradingagents -p "..." --json                   # every event as a JSON line (for scripts)
tradingagents --model anthropic/claude-opus-5-5 --reasoning high
tradingagents --continue                        # resume the latest session
tradingagents --resume <session-id>
```

### 9.2 Subcommands

| Command                                          | Does                                                          |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `tradingagents key <provider>`                   | store a provider's API key (`tauric`, `openai`, `model`, ...) |
| `tradingagents login chatgpt` / `logout chatgpt` | sign in or out of a ChatGPT plan                              |
| `tradingagents sessions`                         | list sessions                                                 |
| `tradingagents sessions delete <id>`             | delete a session (and its cloud copy)                         |
| `tradingagents sync on \| off \| status`         | cloud sync                                                    |
| `tradingagents update`                           | install the latest release                                    |
| `tradingagents web [--port n] [--no-open]`       | open the browser app (on this computer only)                  |

### 9.3 Inside the chat

| Key / command        | Does                                                    |
| -------------------- | ------------------------------------------------------- |
| Enter                | send                                                    |
| Shift+Tab            | switch between **auto** mode and **plan** mode          |
| Esc / Ctrl+C         | stop the running question                               |
| `/model`             | change model and reasoning level                        |
| `/login`             | connect a provider or add a Tauric key                  |
| `/resume`            | open an earlier session                                 |
| `/export`            | save the last answer as PDF, or the session as Markdown |
| `/copy`              | copy the last answer                                    |
| `/agents`, `/skills` | list what is available                                  |
| `/status`            | model, data, sync and session                           |
| `/help`              | all commands and keys                                   |

**Plan mode**: the agent first replies with a research plan; you can run it as is or ask for changes.

### 9.4 Exit codes for `-p`

`0` answered · `1` failed · `2` wrong usage or no model set · `3` stopped at a limit · `130` stopped by Ctrl+C.

---

## 10. The browser app (`tradingagents web`)

Many people find a terminal hard to use, so the same research also runs as a chat page in the browser. It adds no
new backend and no database: it is the same program, the same engine and the same files.

### 10.1 How it fits together

```mermaid
flowchart LR
    Page["Browser page<br/>web/src (React)"] -->|"fetch /api/..."| Server["src/web/server.ts<br/>node:http on 127.0.0.1"]
    Server -->|"Server-Sent Events<br/>/api/sessions/:id/events"| Page
    Server --> Sessions["src/web/sessions.ts"]
    Server --> Runtime["src/web/runtime.ts<br/>settings, keys, model"]
    Sessions --> Engine["engine/ Session<br/>(same as the terminal)"]
    Engine --> Files[("~/.tauric/tradingagents")]
    Runtime --> Files
```

1. `tradingagents web` (`src/cli/main.tsx`) calls `runWeb` in `src/web/server.ts`. It listens on `127.0.0.1:3737`,
   or the next free port of the following 20, prints the address with a private token, and opens the browser.
2. The page (`web/src`, React) is **built into the program**: `scripts/web.ts` bundles it with Bun into
   `src/web/assets.generated.ts`, so the single-file executable needs no extra files.
3. Asking a question is `POST /api/sessions/:id/ask`. The server calls `session.ask(...)` on the engine, exactly as
   the terminal does, and returns at once.
4. The engine's events (`turn.started`, `tool.called`, `model.text.delta`, `agent.completed`, `turn.completed`, ...)
   are sent to the page as they happen over **Server-Sent Events**. Each event has a sequence number, so a page that
   reconnects asks for `?after=<seq>` and misses nothing.
5. The page's reducer (`web/src/transcript.ts`) turns the events into turns: the plan, each tool call, each agent's
   card, the streaming answer, and the numbered sources. It is a pure function, like the terminal's
   `transcript-state.ts`.
6. Sessions are saved by the engine in the same `sessions/<id>.jsonl` files, so a session started in the browser can
   be resumed in the terminal and the other way round (not both at once: the session lock refuses the second).

### 10.2 The page

| Part              | File                          | Shows                                                                                                      |
| ----------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| First-run setup   | `components/Settings.tsx`     | choose a provider and add its key (or your own server) when no model is set                                |
| Sidebar           | `components/Sidebar.tsx`      | new research, search, sessions grouped by day under short titles, delete                                   |
| Welcome           | `components/Welcome.tsx`      | how it works and example questions by area, India first (from `examples.ts`)                               |
| A turn            | `components/TurnView.tsx`     | the question, research steps, the answer, sources, Copy, PDF report, CSV for tables, Try again             |
| Research steps    | `components/Activity.tsx`     | the plan checklist, tool calls with a preview, one card per agent                                          |
| Input             | `components/Composer.tsx`     | the question box (its text kept per session), Auto / Plan first, Ask / Stop, Run the plan, agent questions |
| Crash screen      | `main.tsx`                    | if drawing the page fails, what happened and a Reload button, not an empty page                            |
| Agents and skills | `components/Catalog.tsx`      | the agents and skills on offer, with "Try it"                                                              |
| Settings          | `components/Settings.tsx`     | model and reasoning, providers and keys, market data, sync                                                 |
| Answer text       | `markdown.ts`, `Markdown.tsx` | Markdown with tables; `[1]` becomes a button that shows its source                                         |

### 10.3 Session titles

A session is listed under a few words instead of its whole question (`src/web/titles.ts`):

1. Until it has a title, the question stands in, shortened: openers such as "please" or "can you" dropped, cut at
   its first clause, at most seven words (`shortTitle`).
2. When the session's first answer is complete, the server asks the session's own model, once, for a title of two
   to six words, from the question and the start of the answer (`TITLE_SYSTEM` in `src/agents/prompts.ts`). It is
   a small request without thinking, and it runs after the answer, so it never slows the research.
3. The title is kept in `web-titles.json` (owner-only) and sent to every page following the session as a `title`
   message, so the sidebar and the top bar change without a reload. A failed request leaves the shortened question,
   and the next answer tries again. Deleting the session deletes its title.

The session files are not changed, so the terminal's `/resume` and `sessions` list still show the questions.

### 10.4 The server's API

All routes are under `/api` and answer JSON, except the event stream and the exports.

| Method and path                    | Does                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/status`                  | app version, whether a model is ready, the model, data and sync state           |
| `GET /api/catalog`                 | the agents and skills on offer                                                  |
| `GET /api/providers`               | the model providers, whether each is connected, and their models                |
| `GET /api/sessions`                | the sessions on this computer, newest first                                     |
| `POST /api/sessions`               | start a new session                                                             |
| `GET /api/sessions/:id/events`     | the session's events, live (Server-Sent Events; `?after=` to resume)            |
| `POST /api/sessions/:id/ask`       | ask a question: `{ "question": "...", "mode": "auto" \| "plan" }`               |
| `POST /api/sessions/:id/stop`      | stop the running question                                                       |
| `DELETE /api/sessions/:id`         | delete a session (and its copy in your account when sync is on)                 |
| `GET /api/sessions/:id/export.md`  | the session as Markdown                                                         |
| `GET /api/sessions/:id/export.pdf` | the last answer as a PDF report                                                 |
| `POST /api/settings/key`           | store a provider's key                                                          |
| `POST /api/settings/model`         | choose the model and reasoning                                                  |
| `POST /api/settings/server`        | connect your own OpenAI-compatible server (address, model, key, context window) |
| `POST /api/settings/sync`          | turn sync on or off                                                             |

### 10.5 Security of the local server

The server can use your keys, so it is locked down even though it only runs on your computer:

- It listens on **`127.0.0.1` only**, never on the network.
- A **random token** is made at every start and printed in the address (`?token=...`). Opening that address sets an
  `HttpOnly`, `SameSite=Strict` cookie; any request without it is refused (401/403).
- Requests whose `Host` is not the server's own address are refused (421), which blocks DNS-rebinding attacks.
  Any change (`POST`, `DELETE`) from another site's page is refused (403), and must be JSON (415), at most 256 KB.
- Every response has a strict **Content-Security-Policy**, `X-Frame-Options: DENY`, `nosniff` and `no-referrer`.
- Keys are written with the same code as `tradingagents key` and are **never sent back** to the page; error
  messages are scrubbed of them.
- The model's answer is shown as Markdown with all HTML escaped, and only `http(s)` and `mailto` links are kept.

### 10.6 What it does not do (yet)

- Sessions that are only in your Tauric account are not listed; open one once in the terminal to bring it here.
- Sign-in to a ChatGPT plan is done in a terminal (`tradingagents login chatgpt`); the page then picks it up.
- It is a single-user app on your own computer: it is not meant to be put on a server for others.

---

## 11. Development

### 11.1 Set up and build

```bash
npm ci                    # install dependencies (Node.js 22+)
npm run build             # build:web, then TypeScript → dist/   (tsc -p tsconfig.build.json)
node dist/cli/main.js     # run the build
npm run build:web         # only bundle the browser page (web/) into src/web/assets.generated.ts
npm run web               # build, then open the browser app
npm run typecheck         # type-check src/, scripts/ and web/
npm run lint              # Biome check
npm run format            # Biome format
npm run compile           # build + Bun single executable → dist-bin/tradingagents
```

There is no separate test command in `package.json`; CI runs typecheck, lint, compile and `scripts/smoke.sh`.
The smoke test checks the built executable: it prints its version and help, and answers one `-p` question from a
stub OpenAI-compatible server that the script starts.

Before a pull request, `npm run typecheck`, `npm run lint` and `npm run build` must pass (see
[CONTRIBUTING.md](../CONTRIBUTING.md)).

### 11.2 Scripts folder

| Script                                    | Purpose                                                               |
| ----------------------------------------- | --------------------------------------------------------------------- |
| `compile.ts`                              | bundle `dist/cli/main.js` into one executable with Bun                |
| `web.ts`                                  | bundle the browser app (`web/`) into `src/web/assets.generated.ts`    |
| `runtime.ts`                              | check the Bun runtime used for cross-compiling                        |
| `npm-packages.ts`                         | build the npm packages (`@tauric/tradingagents` + one per platform)   |
| `npm/launcher.js`                         | the small launcher that npm installs, which runs the right executable |
| `install.sh`                              | the `curl ... \| sh` installer (checks SHA256SUMS)                    |
| `release-notes.ts`, `changelog-source.ts` | release notes from `CHANGELOG.md`                                     |
| `smoke.sh`                                | quick check that a built executable starts and answers a question     |

### 11.3 CI/CD (`.github/workflows/`)

| Workflow    | When                          | Does                                          |
| ----------- | ----------------------------- | --------------------------------------------- |
| `build.yml` | push to `main`, pull requests | install, typecheck, lint, compile, smoke test |

That is the only workflow in this repository. The original project's `release.yml` (signed release executables),
`npm.yml` (publishing `@tauric/tradingagents`) and `pages.yml` (its website) were removed: they publish under
Tauric's names and need Tauric's secrets. `.github/dependabot.yml` still proposes dependency updates as pull
requests.

### 11.4 Where to start reading the code

1. `src/cli/main.tsx`: how a run starts.
2. `src/engine/factory.ts`: how all the parts are wired together.
3. `src/engine/engine.ts`: what one question does.
4. `src/agents/loop.ts`: the agent loop.
5. `src/tools/catalog.ts` and one tool, such as `src/tools/quote.ts`.
6. `src/data/routes.ts` and `src/data/router.ts`: where data comes from.
7. `src/engine/session.ts` and `src/store/log.ts`: how things are saved.
8. `src/web/server.ts`, then `web/src/App.tsx` and `web/src/transcript.ts`: the browser app.

### 11.5 Branches and pushing to GitHub

The repository is `github.com/parthsavaliya01/TradeExpert`, with three kinds of branch:

| Branch         | Holds                                                             |
| -------------- | ----------------------------------------------------------------- |
| `main`         | what works; what people clone                                     |
| `Development`  | finished changes, tried together before they go to `main`         |
| one per change | a single piece of work from `Development`, such as `2_csv_export` |

```bash
git checkout Development && git pull
git checkout -b 2_short_description
# edit, then: npm run typecheck && npm run lint && npm run build
git add -A && git commit -m "Say what the change does"
git push -u origin 2_short_description
```

Then a pull request into `Development` on GitHub, and later one from `Development` into `main`. The full routine,
and what not to commit, is in [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## 12. Security and privacy design

- Keys are stored in owner-only files and are **only sent to their own provider**. Error messages never include a
  key (`src/models/scrub.ts`, `src/data/tauric/transport.ts`).
- Secrets are never read from the command line (where they would land in shell history); they are typed at a
  hidden prompt or piped in (`src/cli/secret.ts`).
- Text from the model or a data source is cleaned of terminal control characters before it is printed
  (`src/contracts/printable.ts`).
- The `calc` tool uses its own small parser: nothing the model writes is executed as code.
- Skill `scripts/` folders are never run: TradingAgents has no shell tool.
- The update check is a plain request with no identifiers. Updates are checked against `SHA256SUMS` and test-started
  before they replace the old file.
- Every Tauric response is validated against its OpenAPI schema before use.
- The browser app's server is local-only and token-protected (see section 10.5).

---

## 13. Glossary

| Term            | Meaning                                                                             |
| --------------- | ----------------------------------------------------------------------------------- |
| Turn            | one question and its answer                                                         |
| Step            | one request to the AI model                                                         |
| Main agent      | the agent that receives your question and plans the work                            |
| Sub-agent       | a specialist (equity, macro, quant, risk) the main agent briefs with `run_agent`    |
| Skill           | a written research method the main agent can load                                   |
| Tool            | a function the model can call (data or compute)                                     |
| Capability      | a kind of data request (quotes, statements, ...) that providers implement           |
| Provider        | a data source (Tauric, Yahoo, Polymarket) or an AI model service                    |
| Evidence / `eN` | a recorded tool result the answer can cite                                          |
| Commit          | the session-file entry written when a turn ends                                     |
| Compaction      | summarizing older turns so the conversation fits the model's context window         |
| Sync            | copying session files to your Tauric account                                        |
| Tauric          | Tauric Research, the company behind the project and its data/model API              |
| SSE             | Server-Sent Events: how the browser app receives the engine's events as they happen |

---

## 14. Other documentation

- [README.md](../README.md): what the project is, how to run it, troubleshooting
- [CONTRIBUTING.md](../CONTRIBUTING.md): branches, checks, where to change what
- [SECURITY.md](../SECURITY.md): reporting a security problem
- [CHANGELOG.md](../CHANGELOG.md): what changed, version by version
- [install.md](install.md): from source, one-file build, updates; the original release's installers
- [usage.md](usage.md): terminal, browser app, markets outside the US, sessions, agents and skills, sources, sync, limits
- [models.md](models.md): providers, keys, reasoning, OpenAI-compatible servers
- [configuration.md](configuration.md): files and environment variables
