# TradingAgents

TradingAgents is a terminal-based financial research assistant. It uses a language model and specialist agents to research companies, markets, valuation, quantitative signals, and risk. It gathers information and explains its sources; it does not place trades.

This repository is a personal development copy of [Tauric Research's TradingAgents](https://github.com/TauricResearch/TradingAgents). It keeps the upstream project's Apache-2.0 license and attribution.

## What you can do

- Ask questions about stocks, markets, portfolios, and financial statements.
- Use specialist agents for equity, macro, quantitative, and risk research.
- Choose from hosted model providers, including OpenRouter, or use an OpenAI-compatible server.
- Review cited sources, save reports, and continue previous sessions.

## Run from source

### 1. Install the prerequisites

- [Node.js](https://nodejs.org/) 22 or newer
- npm (included with Node.js)
- Git

Check the installed versions:

```bash
node --version
npm --version
git --version
```

### 2. Open this project folder

```bash
cd ~/Desktop/TradingAgents
```

If you cloned the repository into a different location, use that path instead.

### 3. Install dependencies and build

```bash
npm ci
npm run build
```

The build creates the runnable JavaScript in `dist/`.

### 4. Add your OpenRouter API key

Create a key in [OpenRouter's key settings](https://openrouter.ai/settings/keys). Store it using the project's hidden key prompt:

```bash
node dist/cli/main.js key openrouter
```

Paste the key when prompted. The prompt hides what you type; the key is saved in your user configuration, outside this repository. You can instead provide `OPENROUTER_API_KEY` in your shell environment. Do not put API keys in source files or commit them to Git.

### 5. Start TradingAgents

```bash
node dist/cli/main.js
```

In the terminal app, use `/login` to connect OpenRouter if needed, then `/model` to select **Nemotron 3 Ultra (free)**. Enter a research question and press Enter. The OpenRouter model ID currently used by the project is `nvidia/nemotron-3-ultra-550b-a55b:free`.

The free model can be rate limited or temporarily unavailable. If requests fail, try again later or select another connected model with `/model`.

### Run it again after code changes

Rebuild, then launch:

```bash
npm run build
node dist/cli/main.js
```

## Useful commands

| Command | Purpose |
| --- | --- |
| `/help` | Show available commands and keyboard shortcuts |
| `/model` | Connect to a provider and choose a model |
| `/login` | Save a provider key from inside the app |
| `/status` | Show the active model and session status |
| `/new` | Start a new research session |
| `/resume` | Continue a previous session |
| `/export` | Save an answer or transcript |
| `/exit` | Close the app |

You can also run a one-off question after building:

```bash
node dist/cli/main.js -p "Compare the recent performance and risks of NVDA and AMD"
```

## Development workflow

Work on a task branch, build your changes, then commit and push that branch:

```bash
git switch 1_project_setup
# edit files
npm run build
git status
git add README.md
git commit -m "docs: improve project setup guide"
git push -u origin 1_project_setup
```

Replace the branch and file names as appropriate for your task. If `development` is not on GitHub yet, publish it once with `git push -u origin development`. Then start another task from it:

```bash
git switch development
git pull origin development
git switch -c 2_your_task_name
```

Open a pull request on GitHub to merge a completed task branch into `development`. Merge `development` into `main` when you are ready to publish a stable version.

## Troubleshooting

### `node` is not recognized, or the version is below 22

Install Node.js 22 or newer, reopen your terminal, and check `node --version` again.

### The command says no model is configured

Build the project, store a provider key, and choose a model. For OpenRouter, run `node dist/cli/main.js key openrouter`, then start the app and use `/model`.

### OpenRouter returns an authentication or rate-limit error

Confirm the key is valid in [OpenRouter](https://openrouter.ai/settings/keys). If you set `OPENROUTER_API_KEY`, it takes precedence over the key stored by the app. The free endpoint has changing capacity and rate limits.

### I changed source code but do not see the change

Run `npm run build` again before starting the app.

## More documentation

- [Model providers and API keys](docs/models.md)
- [Commands, sessions, agents, and skills](docs/usage.md)
- [Configuration files and environment variables](docs/configuration.md)
- [Installation options](docs/install.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## License and attribution

This project is distributed under the [Apache-2.0 license](LICENSE). The underlying TradingAgents research paper is available at [arXiv:2412.20138](https://arxiv.org/abs/2412.20138).
