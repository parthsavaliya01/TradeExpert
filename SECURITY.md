# Security

Report a security problem privately through
[GitHub's security advisories](https://github.com/parthsavaliya01/TradeExpert/security/advisories/new),
not in an issue or a pull request.

Say what is affected, how to reproduce it, and what it lets someone do. Give the output of
`node dist/cli/main.js --version` and the commit you run (`git rev-parse --short HEAD`). Remove keys and anything
private first.

Only the latest commit on `main` is supported: a fix lands there.

A problem that is also in the original [TradingAgents](https://github.com/TauricResearch/TradingAgents) (its engine,
tools or terminal app) should be reported to Tauric Research as well, as
[their security policy](https://github.com/TauricResearch/TradingAgents/security/policy) says.

## How the browser app is protected

`tradingagents web` can use your keys, so it:

- listens only on `127.0.0.1`, never on the network;
- needs a random token, made at every start and printed in its address;
- refuses requests from other websites, and requests for another host name;
- never sends a key back to the page.

Details are in [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md#105-security-of-the-local-server).
