# Contributing

How changes are made in this repository: the branches, the checks every change passes, and where things live.
Issues and pull requests are welcome.

## Set up

```bash
git clone https://github.com/parthsavaliya01/TradeExpert.git
cd TradeExpert
npm ci
npm run build
```

Node.js 22 or later is needed. See the [README](README.md#run-it-from-this-repository) to run the app.

## Branches

| Branch         | Holds                                                                   |
| -------------- | ----------------------------------------------------------------------- |
| `main`         | what works and has been checked; what people clone                      |
| `Development`  | finished changes, gathered and tried together before they go to `main`  |
| one per change | a single piece of work, made from `Development`, such as `2_csv_export` |

Name a change's branch with a number and a few words: `1_UI_And_model_changes`, `2_csv_export`.

## Making a change

```bash
git checkout Development
git pull                              # start from the latest
git checkout -b 2_short_description   # a branch for this change

# ... edit, then run the checks below ...

git add -A
git status                            # look at what will be committed
git commit -m "Say what the change does"
git push -u origin 2_short_description
```

Then on GitHub, open a pull request from your branch into `Development`. When `Development` has been tried and
works, open a pull request from `Development` into `main`.

Keep one change to a pull request, and say in it what the change does and why. For a large change or a new
dependency, open an issue first.

## Checks before every push

```bash
npm run typecheck   # types of src/, scripts/ and web/
npm run lint        # style and common mistakes (Biome); `npm run format` fixes formatting
npm run build       # the page and the program build
```

All three must pass. GitHub runs them again on every pull request and every push to `main`
(`.github/workflows/build.yml`). There is no separate test command; for a change to the browser app, also start it
(`npm run web`) and try what changed, on a wide window and a narrow one.

## Where things are

| To change                                          | Edit                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| What the model is told (accuracy rules, plan mode) | `src/agents/prompts.ts`                                              |
| A built-in agent or skill                          | `specs/agents/*.md`, `specs/skills/*/SKILL.md`, then `npm run build` |
| A tool the model can call                          | `src/tools/`                                                         |
| Where data comes from                              | `src/data/routes.ts`, `src/data/<source>/`                           |
| How tickers are read (`RELIANCE.NS`)               | `src/data/instrument-key.ts`                                         |
| The browser page                                   | `web/src/` (`App.tsx`, `components/`, `styles.css`)                  |
| The browser app's example questions                | `web/src/examples.ts`                                                |
| The browser app's server                           | `src/web/`                                                           |
| The terminal app                                   | `src/cli/`                                                           |
| The docs                                           | `README.md`, `docs/`                                                 |

[docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) explains how these parts fit together.

## What not to commit

- Keys, `.env` files, or anything from `~/.tauric/tradingagents/`. Remove keys from logs and screenshots too.
- Built files: `dist/`, `dist-bin/` and `src/web/assets.generated.ts` are made by the build and are in
  `.gitignore`.
- Paths, hosts or settings that only exist on your computer.

## Reporting an issue

Give the output of `node dist/cli/main.js --version`, the model you use, what you did, what you expected and what
happened. Remove keys and anything private first.

## Security

Report a security problem privately, as [SECURITY.md](SECURITY.md) says, not in an issue.

## License

Contributions are made under the [Apache License 2.0](LICENSE), the license of the project. Code that comes from
[TradingAgents](https://github.com/TauricResearch/TradingAgents) keeps its copyright notices.
