# Install

There are two ways to get the program. **Use the first one for this repository**: only it has the browser app,
support for Indian stocks and the other changes listed in the [README](../README.md#what-this-version-adds).

| Way                                           | Has this repository's changes |
| --------------------------------------------- | ----------------------------- |
| [From this repository](#from-this-repository) | yes                           |
| [The original release](#the-original-release) | no: Tauric's TradingAgents    |

## From this repository

You need [Node.js](https://nodejs.org/) 22 or later (it brings npm) and Git, on Linux or macOS. `npm ci` fetches
everything else, Bun included.

```bash
git clone https://github.com/parthsavaliya01/TradeExpert.git
cd TradeExpert
npm ci            # install the dependencies, exactly as package-lock.json lists them
npm run build     # build the browser page and the program into dist/
```

Then run it from that folder:

```bash
npm run web                  # build, then open the browser app
node dist/cli/main.js web    # open the browser app (already built)
node dist/cli/main.js        # the chat in the terminal
```

The app runs while its terminal stays open; Ctrl+C stops it. The [README](../README.md#run-it-from-this-repository)
walks through the first start.

### A `tradingagents` command

```bash
npm link                         # once; add sudo if Node.js was installed for all users
tradingagents web                # from any folder
npm unlink -g tradingagents      # to remove the command
```

The command runs this folder's `dist/`, so it follows what you build there.

### One file, for another computer

```bash
npm run compile                  # writes dist-bin/tradingagents (about 110 MB)
./dist-bin/tradingagents web
```

The file holds the program, the browser page and its own runtime, so the computer it is copied to needs no Node.js.
It is built for the system it is built on (for example Linux x64); build it on a Mac for a Mac.

### Updates

```bash
git pull
npm ci
npm run build
```

Settings, keys and sessions are not in the folder (they are in `~/.tauric/tradingagents/`), so they stay as they
are. `tradingagents update` does not apply to a copy built from source: it says so, and points to the original
installer, which would replace this version with the original one. The app may also say that a newer TradingAgents
release is out, which is about the original; `TRADINGAGENTS_NO_UPDATE_CHECK=1` turns the check off.

### Uninstall

Delete the folder, run `npm unlink -g tradingagents` if you linked it, and delete `~/.tauric/tradingagents/` to remove
settings, keys and sessions too.

## The original release

These install Tauric Research's TradingAgents as released, **without this repository's changes**. They are kept here
for reference.

TradingAgents is one executable file. Builds are published for Linux (x64 and arm64, glibc) and macOS (Intel and
Apple silicon).

### With the installer

```bash
curl -fsSL https://tauric.ai/tradingagents/install.sh | sh
```

It installs the latest release for your machine into `~/.local/bin` (or `TRADINGAGENTS_INSTALL_DIR`), after checking it against the release's `SHA256SUMS`. To install a particular release, name its version: `curl -fsSL https://tauric.ai/tradingagents/install.sh | sh -s -- 1.2.3`. It runs as your own user and never asks for elevated rights.

### With npm

```bash
npm i -g @tauric/tradingagents
```

It installs the executable for your machine as a package of its own; update it the same way.

### From a release

Download the file for your machine (`tradingagents-linux-x64`, `tradingagents-linux-arm64`, `tradingagents-darwin-x64` or `tradingagents-darwin-arm64`) and `SHA256SUMS` from the [releases page](https://github.com/TauricResearch/TradingAgents/releases), check it, and put it on your `PATH`:

```bash
sha256sum --check --ignore-missing SHA256SUMS      # on macOS: shasum -a 256 --check --ignore-missing SHA256SUMS
mkdir -p ~/.local/bin
chmod +x tradingagents-linux-x64                   # the file you downloaded
mv tradingagents-linux-x64 ~/.local/bin/tradingagents
```

If `~/.local/bin` is not on your `PATH` yet, add it in your shell's profile.

On macOS, a file downloaded in a browser may have to be allowed the first time: under System Settings > Privacy & Security, or with `xattr -d com.apple.quarantine <file>`.

### Updates of the original release

A session in the terminal checks for a newer release at most once a day, in the background. At the next start it asks whether to update now, skip, or skip until a newer release than that one is out; updating runs `tradingagents update` (or npm's command for an npm install), and the new version runs from the following start. A copy installed another way is told what to run instead. The check is a plain request for the latest release: no identifier, and nothing about your questions. `TRADINGAGENTS_NO_UPDATE_CHECK=1` turns it off. Nothing is installed without you asking, and `-p` never asks.

To update, run:

```bash
tradingagents update
```

It downloads the latest release, checks it against `SHA256SUMS`, makes sure it starts, and then puts it in place of the old file in one step. A copy installed by a package manager, or in a folder you cannot write, is left alone, with what to do instead.

After an update, the first session shows what is new once; `/changelog` shows it again.
