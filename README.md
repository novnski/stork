<p align="center">
  <a href="https://stork.codes">
    <img src="./assets/prod/stork-black-web-icon-192x192.png" width="80" height="80" alt="Acvila logo" />
  </a>
</p>

<h1 align="center">Acvila</h1>

<p align="center">The open-source control plane for coding agents.</p>

<p align="center">
  <a href="https://stork.codes/download"><strong>Download</strong></a> ·
  <a href="https://apps.apple.com/us/app/stork-remote-claude-more/id6787819824">iOS</a> ·
  <a href="https://play.google.com/store/apps/details?id=com.novnski.stork">Android</a> ·
  <a href="https://app.stork.codes">Web</a> ·
  <a href="./docs/README.md">Docs</a> ·
  <a href="https://discord.gg/jn4EGJjrvv">Discord</a>
</p>

<p align="center">
  <a href="https://stork.codes">
    <img src="./.github/readme/hero.webp" width="100%" alt="Acvila on desktop with a finished Claude thread, next to the phone app asking to approve a command from Codex" />
  </a>
</p>

Acvila runs the coding agents on your machine and gives them one fast interface. Start a thread at your desk, then approve the next step from your phone.

It works with Claude Code, Codex, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx, and any [ACP](./docs/user/providers-acp.md) agent. If an agent is set up on your computer, Acvila can control it.

## What you get

- **Your subscriptions.** Acvila does not resell tokens. It drives the agents you are already signed in to.
- **Every agent in one place.** Change models in the middle of a thread. Let Claude hand a task to Codex.
- **Desktop, web, and phone.** One server, and every client shows the same threads. There are apps for iOS and Android.
- **Remote ready.** Run agents on any machine. Connect over your local network, Tailscale, or [Acvila Connect](./docs/user/remote-access.md).
- **Git built in.** Each thread can work in its own worktree. Review the diff, then commit, push, and open a pull request with one button.
- **Fast.** Performance is a feature here. We measure it, and we treat a dropped frame as a bug.
- **Open.** Source code is MIT licensed. If you don't like something, fork it under your own branding (see [Trademarks and forks](#trademarks-and-forks)).

## Install

### Desktop app

[Download Acvila](https://stork.codes/download) for macOS, Windows, or Linux. You can also use a package manager:

| Platform       | Command                                                           |
| -------------- | ----------------------------------------------------------------- |
| macOS          | `brew install --cask stork`                                       |
| Windows        | `winget install Novnski.Acvila` or `scoop install extras/stork`   |
| Arch Linux     | `yay -S stork-bin`                                                |
| Nix            | `nix profile add github:NixOS/nixpkgs/nixos-unstable#stork`       |
| Debian, Ubuntu | `.deb` from [Releases](https://github.com/novnski/stork/releases) |

If you haven't added the Extras bucket, run `scoop bucket add extras` before installing with Scoop.

### Command line

This installs the `t3` command. Run `t3` to start the server and open the web app.

```bash
curl -fsSL https://stork.codes/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://stork.codes/install.ps1 | iex
```

To try it once without an install, run `npx t3@latest`.

### Phone

Get the app from the [App Store](https://apps.apple.com/us/app/stork-remote-claude-more/id6787819824) or [Google Play](https://play.google.com/store/apps/details?id=com.novnski.stork). Then follow [remote access](./docs/user/remote-access.md) to connect it to your computer.

### Sign in to an agent

Acvila needs one agent that is installed and signed in. For example, install [Claude Code](https://claude.com/product/claude-code) and run `claude auth login`, or install [Codex CLI](https://developers.openai.com/codex/cli) and run `codex login`.

[Provider setup](./docs/user/install.md#providers) has the steps for each agent. [Install Acvila](./docs/user/install.md) covers nightly builds, AppImage, WSL, and NixOS.

## "Wait, what are you selling me?"

Nothing. We built Acvila because we wanted the best possible development experience with agents. We were inspired by existing solutions like the Codex desktop app, Conductor, Claude Desktop and Cursor Glass, but none met our bar.

We wanted something performant, remote-ready, and truly open. If we ever go the wrong direction, we want you to have everything you need to fork the source code and build the tool that you want, under your own name and branding.

## Documentation

- [Install and first run](./docs/user/install.md)
- [Remote access from a phone or another machine](./docs/user/remote-access.md)
- [Permission modes](./docs/user/permission-modes.md)
- [Source control](./docs/user/source-control.md)
- [Connect outside agents over MCP](./docs/user/outside-agents.md)
- [FAQ](./docs/user/faq.md)

[All docs](./docs/README.md) has the full list.

## Contributing

We have limited review capacity. Small, focused fixes are the most likely to be merged. Features need an approved discussion first.

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you report a bug or open a pull request.
- Put feature requests in [Ideas](https://github.com/novnski/stork/discussions/categories/ideas).
- Build from source with the [development runbook](./docs/operations/00_development.md#first-checkout). The [architecture overview](./docs/internals/01_architecture.md) explains how it works.
- Get help in [Discord](https://discord.gg/jn4EGJjrvv).

## License

The source code in this repository is licensed under the [MIT License](./LICENSE).

## Trademarks and forks

The MIT license applies **only to the source code**. It does not grant any rights to Novnski, Inc.'s trademarks, branding, or trade dress, including the **Acvila** name, wordmark, logos, and application icons.

If you fork, redistribute, or build on Acvila's source code:

- **Use your own branding.** Replace the Acvila name, wordmark, logos, and application icons in any public fork, redistributed build, website, package, or app store listing.
- **Be explicitly clear that your project is unofficial.** Do not use the Acvila name, wordmark, logo, or branding in your own projects without making it unmistakably clear that your project is unofficial and not affiliated with or endorsed by Novnski, Inc.

Using our name, wordmark, logo, or branding in a way that suggests official status or affiliation is trademark infringement and unlawful. **Any project indicating or implying that it is an official version of Acvila when it is not will be pursued to the full extent of the law.**

See [TRADEMARK.md](./TRADEMARK.md) for the full trademark and branding policy.
