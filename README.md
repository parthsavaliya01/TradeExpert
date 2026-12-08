<h1 align="center">TradeExpert</h1>

<p align="center">
  An AI research team for the stock market, in your browser.<br>
  Ask about a company, a sector, the economy or a portfolio, in the US or India, and get an answer in which
  every figure links to the data it came from.
</p>

<p align="center">
  <img src="assets/web-app.png" alt="The TradeExpert browser app: a sidebar of sessions, example questions for Indian stocks, and the question box" width="100%">
</p>

> **Based on [TradingAgents](https://github.com/TauricResearch/TradingAgents)** by Tauric Research (Apache-2.0).
> This repository adds a browser app, support for Indian (NSE and BSE) stocks, and stricter rules for accurate
> answers; see [What this version adds](#what-this-version-adds). The program and its command are still called
> `tradingagents`.

## Contents

- [What it does](#what-it-does)
- [What this version adds](#what-this-version-adds)
- [Run it from this repository](#run-it-from-this-repository)
- [Choose a model](#choose-a-model)
- [Using the browser app](#using-the-browser-app)
- [Using the terminal](#using-the-terminal)
- [Indian stocks](#indian-stocks)
- [Agents and skills](#agents-and-skills)
- [Update your copy](#update-your-copy)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)
- [Documentation](#documentation)
- [Credits, citation and license](#credits-citation-and-license)

## What it does

You ask a question in plain words. A main AI agent plans the research, fetches the data it needs (prices,
financial statements, filings, news, economic series), computes the figures (returns, risk, correlation,
technical indicators, valuations), and for depth hands parts of the work to four specialist agents: Equity, Macro,
Quant and Risk. The answer cites every figure, `[1]`, `[2]`, with a numbered list of sources under it.

- It **researches and answers; it does not place trades.** There is no broker connection.
- It runs **on your computer**. Your keys and sessions stay in `~/.tauric/tradingagents/` as plain files; there is
  no database and no hosted server.
- It works **in the browser** (`tradingagents web`) or **in the terminal** (`tradingagents`), with the same
  sessions and settings in both.

## What this version adds

| Change                | What it gives you                                                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Browser app           | `tradingagents web`: a chat page with sessions, example questions, live research steps, sources a click away, PDF and CSV export |
| Indian stocks         | `RELIANCE.NS`, `NSE:RELIANCE` and `XNSE:RELIANCE` all work (BSE too), with prices in INR                                         |
| More accurate answers | no figure from memory given as current, missing data said as missing, the currency named with every price                        |
| Setup in the browser  | choose a model and paste its key on the first start; for your own server, set its context window too                             |
| Short session titles  | each session listed under a few words the model writes from the conversation, such as "Reliance and TCS NSE Quotes"              |
| Reliability           | typed questions survive a reload, Try again on a failed question, a Reload button instead of a blank page                        |
| Docs                  | this README, [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) (how the project works) and the guides in [docs/](docs/)       |

The full list is in [CHANGELOG.md](CHANGELOG.md), under Unreleased.

## Run it from this repository

### 1. What you need

| Tool                           | Version            | Check with       |
| ------------------------------ | ------------------ | ---------------- |
| [Node.js](https://nodejs.org/) | 22 or later        | `node --version` |
| npm                            | comes with Node.js | `npm --version`  |
| Git                            | any recent version | `git --version`  |

It runs on Linux and macOS. Nothing else needs installing: `npm ci` also fetches Bun, which builds the browser page.

### 2. Get the code and build it

```bash
git clone https://github.com/parthsavaliya01/TradeExpert.git
cd TradeExpert
npm ci            # install the exact dependency versions in package-lock.json
npm run build     # build the browser page, then compile the program into dist/
```

`npm run build` prints `web: ... KiB of script` when the page is built, and finishes without errors.

### 3. Start it

```bash
npm run web
```

This builds again (in a few seconds) and starts the app. The terminal prints an address such as
`http://127.0.0.1:3737/?token=...` and your browser opens it. **Keep that terminal open**: the app runs as long as
it does. **Ctrl+C** in it stops the app.

Already built? Start it faster without building:

```bash
node dist/cli/main.js web              # the browser app
node dist/cli/main.js                  # the chat in the terminal
node dist/cli/main.js web --port 8080  # on another port
node dist/cli/main.js web --no-open    # print the address without opening the browser
```

### 4. First start: choose a model

The first time, the page asks where answers come from. Pick a provider, paste its API key and press Save (see
[Choose a model](#choose-a-model)). Then type a question and press Enter, or click one of the example questions.

### 5. Optional: a `tradingagents` command

To type `tradingagents` instead of `node dist/cli/main.js`, link this folder once:

```bash
npm link                 # add sudo if Node.js was installed for all users
tradingagents web        # now works from any folder
npm unlink -g tradingagents   # to remove the command again
```

The command runs this folder's build, so after `git pull` and `npm run build` it runs the new version.

## Choose a model

Any of these can answer; you need one. Keys are stored on your computer only, readable only by you, and sent only
to their own provider.

| Provider                                  | What you need                                                  | Free to try?                            |
| ----------------------------------------- | -------------------------------------------------------------- | --------------------------------------- |
| Google Gemini                             | a key from [aistudio.google.com](https://aistudio.google.com/) | yes, a free tier with usage limits      |
| OpenRouter                                | a key from [openrouter.ai](https://openrouter.ai/)             | yes, models named `:free`; then credits |
| Tauric AI                                 | a key from [tauric.ai](https://tauric.ai/signup)               | see Tauric's site                       |
| OpenAI, Anthropic, DeepSeek               | their API key                                                  | paid                                    |
| ChatGPT plan                              | `tradingagents login chatgpt` in a terminal                    | your plan                               |
| Your own server (Ollama, vLLM, LM Studio) | its address and model name                                     | free, on your hardware                  |

Add or change a key in the browser under **Settings**, or in the terminal:

```bash
node dist/cli/main.js key google       # or: openrouter, openai, anthropic, deepseek, tauric
```

A model must handle tools well, since the research is done with tool calls. Free tiers allow few requests a minute,
and one question can make many (the main agent plus up to four specialists), so start with short questions.
Free limits and prices change; check the provider's page. More in [docs/models.md](docs/models.md).

**A Tauric API key adds market data** (statements, filings, news, macro series) for US companies on top of any model.
Without it, prices and price history come from Yahoo Finance.

## Using the browser app

| To                             | Do                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| Ask                            | type in the box at the bottom and press Enter (Shift+Enter for a new line)                |
| Review the plan first          | choose **Plan first**, then **Run it** or type what to change                             |
| Follow the research            | the plan, each tool call and each specialist show as they run; the timer is at the top    |
| Stop                           | **Stop**, or Esc                                                                          |
| See where a figure came from   | click its `[1]`: the source is highlighted under the answer                               |
| Save                           | **PDF report** under an answer, **CSV** on a table, **Export** (top) for the session      |
| Ask again after a failure      | **Try again**                                                                             |
| Go back to earlier research    | the sidebar: each session under a short title (hover for the whole question), with search |
| Start new research             | **New research**, or Ctrl+K                                                               |
| Change the model, keys or sync | **Settings**                                                                              |
| See the agents and skills      | **Agents and skills**                                                                     |

Research goes on when the tab is in the background: its title changes to "Answer ready" when it is done. The app
answers only at `127.0.0.1`, so other computers cannot reach it, and only with the private token in its address.
Details in [docs/usage.md](docs/usage.md#in-the-browser).

## Using the terminal

```bash
node dist/cli/main.js                                  # interactive chat
node dist/cli/main.js -p "How did TCS.NS do this year?" # one question, then exit
node dist/cli/main.js sessions                         # list saved sessions
node dist/cli/main.js --continue                       # go on with the latest one
```

| In the chat | Does                                                             |
| ----------- | ---------------------------------------------------------------- |
| `/`         | open the commands                                                |
| `/model`    | choose the model and how hard it reasons                         |
| `/resume`   | resume an earlier session                                        |
| `/export`   | save the last answer as a PDF report, or the session as Markdown |
| `/copy`     | copy the last answer                                             |
| `/help`     | list every command and key                                       |

Shift+Tab switches to plan mode. Esc stops a running question. More in [docs/usage.md](docs/usage.md).

## Indian stocks

Write an NSE or BSE stock with its exchange, any of these ways:

| Exchange | Ways to write it                               |
| -------- | ---------------------------------------------- |
| NSE      | `RELIANCE.NS`, `NSE:RELIANCE`, `XNSE:RELIANCE` |
| BSE      | `RELIANCE.BO`, `BSE:RELIANCE`, `XBOM:RELIANCE` |

What is available for them:

| Data                                                                    | Indian stocks                            |
| ----------------------------------------------------------------------- | ---------------------------------------- |
| Latest price, price history                                             | yes, from Yahoo Finance, in INR          |
| Returns, volatility, drawdowns, correlation, technicals, portfolio risk | yes, computed from the prices            |
| Financial statements, filings, estimates, ownership                     | no: these cover US-listed companies only |

For an Indian stock the answer says when fundamentals are missing, instead of filling them in from memory. The
**India** tab on the welcome page has questions to start from.

## Agents and skills

The main agent plans and reads what a question needs; for depth it briefs specialists, each in its own context:

| Agent           | Covers                                                                           |
| --------------- | -------------------------------------------------------------------------------- |
| Equity Research | a company's statements, filings, estimates, valuation, ownership and news        |
| Macro Strategy  | growth, inflation, rates and the yield curve, credit, sectors, cross-asset moves |
| Quant Research  | returns, volatility, drawdowns, correlation and beta, technical indicators       |
| Risk Analysis   | what could make a position lose, and what would show it early                    |

For a known kind of research it follows a skill:

| Area      | Skills                                                                                 |
| --------- | -------------------------------------------------------------------------------------- |
| Companies | company snapshot, earnings preview and review, filing review, full analysis            |
| Valuation | DCF, relative valuation, scenario analysis                                             |
| Markets   | macro outlook, market brief, performance comparison, sector review, technical analysis |
| Risk      | portfolio review, risk assessment, thesis review                                       |

You can add your own agents and skills as Markdown files ([docs/usage.md](docs/usage.md#your-own-agents-and-skills)).

<p align="center">
  <img src="assets/taxonomy.svg" alt="What the agent can call on: the main agent's tools, its data and compute tools, its agents and its skills" width="100%">
</p>

## Update your copy

```bash
git pull          # get the latest code
npm ci            # in case dependencies changed
npm run build     # build again
```

Then start it as before. Your sessions and keys are kept: they live in `~/.tauric/tradingagents/`, not in this
folder.

Do not use `tradingagents update` or the `install.sh` installer from tauric.ai for this copy: they install the
original TradingAgents release, without this repository's changes. The app may say that a newer TradingAgents
release is out; that is about the original. To turn that notice off, start it with
`TRADINGAGENTS_NO_UPDATE_CHECK=1`.

## Troubleshooting

| Problem                                                              | Fix                                                                                                 |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `node: command not found`, or an error about the Node version        | install Node.js 22 or later, then open a new terminal                                               |
| `bun: not found` during the build                                    | run `npm ci` again (it fetches Bun); do not use `npm ci --ignore-scripts`                           |
| The browser did not open                                             | copy the `http://127.0.0.1:...?token=...` address from the terminal into the browser                |
| "Open the full address that tradingagents web printed"               | open the whole address, with `?token=`, from the terminal; a new token is made at every start       |
| The port is taken                                                    | the app takes the next free port by itself, or choose one: `node dist/cli/main.js web --port 8080`  |
| "This site can't be reached"                                         | the app stopped: start it again, and keep its terminal open                                         |
| "Session ... is open in another terminal"                            | close that session in the terminal (or the other browser app), then reload                          |
| "The model's context window is unknown, so 32,768 tokens is assumed" | for your own server, set the context window in Settings, from the model's page                      |
| A question fails with a rate limit or quota message                  | free tiers allow few requests a minute: wait a minute and press **Try again**, or use a paid key    |
| An Indian stock is not found                                         | write it with its exchange: `RELIANCE.NS`, not `RELIANCE`                                           |
| `npm ci` shows a security notice about `cross-spawn`                 | it comes from a dependency of `yahoo-finance2` and concerns Windows; the app does not use that part |

## For developers

```bash
npm run build       # build the page (web/) and the program (src/) into dist/
npm run web         # build, then start the browser app
npm run typecheck   # check the types of src/, scripts/ and web/
npm run lint        # check style and common mistakes (Biome)
npm run format      # format every file
```

There is no separate test command: `npm run typecheck`, `npm run lint` and `npm run build` must all pass before a
change is merged. GitHub runs them on every push to `main` and every pull request (`.github/workflows/build.yml`).

| Folder     | What is in it                                                             |
| ---------- | ------------------------------------------------------------------------- |
| `src/`     | the program: engine, agents, tools, data sources, models, terminal UI     |
| `src/web/` | the local server behind the browser app                                   |
| `web/`     | the browser page (React)                                                  |
| `specs/`   | the built-in agents and skills, as Markdown                               |
| `scripts/` | build scripts (`web.ts` bundles the page)                                 |
| `docs/`    | the guides, and `PROJECT_OVERVIEW.md`, which explains how everything fits |

Branches: `main` holds what works, `Development` collects finished work, and each change gets its own branch made
from `Development`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [Project overview](docs/PROJECT_OVERVIEW.md): how the whole project works, folder by folder, with diagrams.
- [Usage](docs/usage.md): the terminal, the browser app, markets outside the US, sessions, agents and skills, sources, sync and limits.
- [Models](docs/models.md): providers, keys, reasoning and your own servers.
- [Configuration](docs/configuration.md): the files it keeps and the environment variables it reads.
- [Install](docs/install.md): running from source, and the original release's installers.

To report a problem or propose a change, see [CONTRIBUTING.md](CONTRIBUTING.md); for a security problem,
[SECURITY.md](SECURITY.md).

## Credits, citation and license

This project builds on [TradingAgents](https://github.com/TauricResearch/TradingAgents) by
[Tauric Research](https://tauric.ai/), released under the Apache License 2.0. The agent engine, tools, data
sources, built-in agents and skills, and terminal app are theirs; this repository adds the browser app, support for
listings outside the US, the accuracy rules in the prompts, and these docs. "TradingAgents" and "Tauric" are
Tauric Research's names; their use here only says where the project comes from.

If you use it in research, cite the TradingAgents paper:

```bibtex
@article{xiao2024tradingagents,
  title={TradingAgents: Multi-agents LLM financial trading framework},
  author={Xiao, Yijia and Sun, Edward and Luo, Di and Wang, Wei},
  journal={arXiv preprint arXiv:2412.20138},
  year={2024}
}
```

Apache-2.0. See [LICENSE](LICENSE). It is for research, not financial advice: check figures against their sources
before acting on them.
