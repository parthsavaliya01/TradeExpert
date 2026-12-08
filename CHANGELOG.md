# Changelog

This repository's changes are under Unreleased; the versions below them are the original
[TradingAgents](https://github.com/TauricResearch/TradingAgents) releases it builds on.

## Unreleased

### Browser app and accuracy (2026-12-08)

- `tradingagents web` opens TradingAgents in your browser: a chat with sessions in a sidebar, example questions, the plan, tools and agents shown as they run, sources a click away, plan and question replies as buttons, PDF and Markdown export, and settings for models, keys and sync. It runs on this computer only, behind a private address. `--port` chooses the port and `--no-open` only prints the address.
- Connecting your own server can set its context window.
- Listings outside the US can be written as they usually are: `RELIANCE.NS` and `NSE:RELIANCE` are read as `XNSE:RELIANCE`, and `.BO`, `.TO`, `.HK`, `.DE`, `.PA` and `.AX` the same way. The tools say how to write such a listing.
- Answers keep to what the tools returned: a figure known only from training is left out or marked as from memory, the fundamentals of a listing outside the US are said to be missing, and each price names its currency.
- In the browser: example questions for Indian stocks, CSV for a table in an answer, Try again for a question that failed or was stopped, the time a question has taken, the tab's title when an answer is ready, Jump to latest, what is typed kept across reloads, `/` and Ctrl+K, and a page that shows a way back when it breaks.

### Session titles (2026-12-08)

- In the browser, each session is listed under a short title, such as "Reliance and TCS NSE Quotes", instead of its whole question. After the first answer the session's model writes it, in one short request; until then, or when that fails, the question stands in, shortened. Hovering shows the whole question, and search finds a session by either. The titles are kept in `web-titles.json`.

### Repository and docs (2026-12-08)

- The README says how to run the project from this repository, step by step, how to update it, and what to do when something goes wrong; it shows the browser app and credits the original project.
- The install guide puts running from source first, with a `tradingagents` command through `npm link` and a one-file build (`npm run compile`); the original release's installers follow, marked as such.
- CONTRIBUTING describes the branches (`main`, `Development`, one per change), the checks before a push and where to change what; SECURITY, the issue forms and the project overview point to this repository.
- The original project's release, npm and website workflows are removed; the build check stays.

## 1.0.1 (2026-11-25)

- A plan's report asks the question the planning started from; replies added while planning follow it in the PDF.
- A report opens with the answer, without the progress notes written along the way.
- Price history reads two, three and five years.
- A year of price history that spans February 29 is no longer refused.
- Storing a key names the provider's API key (for example, "Stored the Tauric API key").
- A correlation of returns needs at least three returns (four shared dates); over three dates it reported a perfect +1 or -1.

## 1.0.0 (2026-11-24)

- TradingAgents: Towards Agentic Finance Research.

### Research

- Agents: Equity Research, Macro Strategy, Quant Research and Risk Analysis research in parallel and report back.
- Skills: sixteen built-in research methods, from an earnings review to a DCF valuation.
- Your own agents and skills, as Markdown files.
- Plan mode: review and revise a research plan before it runs.
- Sources: every figure is cited to the data it came from.

### Data and models

- Data: with a Tauric API key, market data, fundamentals, filings, news, economic series and prediction-market odds.
- Compute: statistics, risk, technical indicators, valuation and portfolio construction over the data read.
- Models: Tauric AI, OpenAI, Anthropic, Google, DeepSeek, OpenRouter, AI subscriptions (ChatGPT), or self-hosted models.

### Sessions and output

- Sessions: resume any session, and sync sessions to your Tauric account.
- Export: a PDF report or Markdown; `/copy` copies the answer.
- Scripting: `tradingagents -p` answers one question; `--json` streams events; `--limit` caps time, tokens and steps.

### Install

- `curl -fsSL https://tauric.ai/tradingagents/install.sh | sh` or `npm i -g @tauric/tradingagents`; updates are offered at start.
