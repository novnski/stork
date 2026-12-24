# Install Stork

Stork runs coding agents on your computer (or server) and lets you control them from the desktop app, web app, or mobile app. Install Stork on the machine where your agents will run first.

## Requirements

You need at least one installed, authenticated coding agent (provider) before starting a thread. You can launch Stork first and set up providers from the [Welcome page](./welcome-page.md) or **Settings → Providers**.

## Command line

Install the `stork` command to `~/.local/bin`:

```bash
# macOS / Linux
curl -fsSL https://stork.codes/install.sh | sh
```

```powershell
# Windows (PowerShell)
irm https://stork.codes/install.ps1 | iex
```

Set `STORK_CHANNEL=nightly` for nightly builds or `STORK_VERSION=<ver>` to pin a version. To try once without installing, run `npx t3@latest` (requires Node.js; always runs the latest stable release).

| Task                          | Command                                                                    |
| ----------------------------- | -------------------------------------------------------------------------- |
| Start server and open web app | `stork` (or `stork ./my-project`)                                          |
| Start server without browser  | `stork serve`                                                              |
| Set up remote access          | `stork up` ([Remote access](./remote-access.md))                           |
| Run in the background         | `stork service install` ([Background service](./background-service.md))    |
| Update                        | `stork update`                                                             |
| Reclaim database space        | `stork doctor` ([Details](./background-service.md#reclaim-database-space)) |
| Uninstall                     | `stork uninstall`                                                          |

If `stork` reports a server is already running, connect with `stork pair` or pass a separate `--base-dir`. Run `stork --help` for all commands.

### Intel Macs

There is no standalone `stork` binary for Intel Macs—use the desktop app, or build a server from source with `vp` ([development runbook](https://github.com/novnski/stork/blob/main/docs/operations/00_development.md#first-checkout)):

```bash
git clone https://github.com/novnski/stork
cd stork && vp i && vp run build:desktop
node apps/server/dist/bin.mjs
```

## Desktop app

Choose your installer on the [download page](https://stork.codes/download) or install via a package manager:

| Platform                | Command                                                        |
| ----------------------- | -------------------------------------------------------------- |
| macOS                   | `brew install --cask stork`                                    |
| Windows                 | `winget install Novnski.Stork` or `scoop install extras/stork` |
| Debian / Ubuntu         | `sudo apt install ./Stork-*.deb`                               |
| Arch Linux              | `yay -S stork-bin` (or `yay -S stork-nightly-bin`)             |
| Nix (flakes, Nix 2.30+) | `nix profile add github:NixOS/nixpkgs/nixos-unstable#stork`    |

If you haven't added the Extras bucket, run `scoop bucket add extras` before installing with Scoop.

- **Ubuntu and Debian**: Install the `.deb` package. Stork asks for your password when it installs an update.
- **Linux AppImage**: Make the file executable and run it directly (`chmod +x ./Stork-*.AppImage && ./Stork-*.AppImage`). Extracted copies cannot update themselves. If you already extracted the app, point your shortcut to the original AppImage. On Ubuntu or Debian, you can also install the `.deb` and use its launcher.
- **Arch Linux**: Update AUR packages with your AUR helper (`yay -Syu`).
- **NixOS / Home Manager**: Add `pkgs.stork` to `environment.systemPackages` or `home.packages` (`stork-desktop` launches the app; `stork` is included). Update via Nix rather than the in-app updater.

### The `stork` command

The desktop app bundles `stork` and sets it up on first launch (manage anytime under **Settings → About → t3 command**). Use **Add to PATH** if needed, then open a new terminal.

- **Open a folder in the running desktop app**: Run `stork app` (or `stork app ../my-project`) from a terminal, or drag folders from your file manager onto the desktop sidebar.

### Windows Subsystem for Linux

Select a WSL distro in **Settings → Sharing & access** to run agents and projects inside WSL (install provider CLIs inside that distro). Stork manages its own server runtime inside WSL automatically. With **WSL only** on, the `stork` command installs inside that distro, where it uses the same server and data as the app.

## Mobile app

Install from the [App Store](https://apps.apple.com/us/app/stork-remote-claude-more/id6787819824) or [Google Play](https://play.google.com/store/apps/details?id=com.novnski.stork) (QR codes are also in **Settings → About → Mobile app**). The mobile app connects to a server on another machine via [remote access](./remote-access.md).

- Store builds work with both Stable and Nightly servers. Optional Android beta APKs are under [Android beta releases](https://github.com/novnski/stork/releases?q=android-beta-).
- If the mobile app crashes on launch, open **Settings → Diagnostics** on the next launch to copy recent startup crash reports.

## Providers

Open **Settings → Providers**, select the environment, and enable the providers you use. Installation and sign-in always happen on the **environment's machine**. The mobile app lists each account once for all your environments: tap one, then an environment, to turn it on, sign in, or change its settings and environment variables. **Add provider** adds another account or provider to the environments you choose. If Codex, Claude or Antigravity is missing on an environment, you can install it there as you sign in. The same page updates a provider that is behind, or shows the command to run when Stork can't update that installation.

| Provider         | Install and authenticate                                                                                                                | Guide                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Codex**        | **Set up** on the Welcome page installs [Codex CLI](https://developers.openai.com/codex/cli) and signs in, or run `codex login`.        | [Codex](./providers-codex.md)             |
| **Claude**       | **Set up** on the Welcome page installs [Claude Code](https://claude.com/product/claude-code) and signs in, or run `claude auth login`. | [Claude](./providers-claude.md)           |
| **Grok Build**   | Enable Grok Build and sign in in Settings, or set `CURSOR_API_KEY`.                                                                     | [Grok Build](./providers-grok.md)         |
| **Antigravity**  | **Set up** on the Welcome page installs Google's CLI (or the managed runtime) and signs in with Google.                                 | [Antigravity](./providers-antigravity.md) |
| **OpenCode**     | Install [OpenCode](https://opencode.ai) and run `opencode auth login`.                                                                  | [OpenCode](./providers-opencode.md)       |
| **Kiro**         | Install [Kiro CLI](https://kiro.dev/docs/cli/) and run `kiro-cli login`.                                                                | [Kiro](./providers-kiro.md)               |
| **Pi**           | Install [Pi](./providers-pi.md) (Node.js 22.19+) and run `pi` → `/login`.                                                               | [Pi](./providers-pi.md)                   |
| **Muse Code**    | Install [Muse Code](https://dev.meta.ai/docs/muse-code) and run `muse login`.                                                           | [Muse Code](./providers-muse.md)          |
| **fx**           | Install [fx](https://fx.sh) and run `fx login`.                                                                                         | [fx](./providers-fx.md)                   |
| **ACP Registry** | Add GitHub Copilot and other agents in **Settings → Providers → Add provider → Show more**.                                             | [ACP](./providers-acp.md)                 |

- **Binary path**: If a CLI isn't on the server's `PATH` (common with version managers), set **Binary path** in the provider's settings.
- **Updates**: Click **Update now** on outdated provider cards (supports Homebrew, mise `latest`, npm/pnpm/Yarn/Bun/Volta/Vite+, or the CLI's own updater; update Nix, Chocolatey, or pinned mise installs manually).
- **Multiple instances**: Add extra provider instances for separate accounts, API keys, or custom endpoints (mark secret env vars as sensitive).

### Provider check timeouts

If a working CLI times out during Stork's readiness check, increase its probe deadline (in milliseconds) in the server's environment (or systemd override / `service.env`) and restart:

```bash
STORK_CODEX_PROBE_TIMEOUT_MS=60000 STORK_CLAUDE_PROBE_TIMEOUT_MS=60000 t3 serve
```

| Provider     | Environment variable                  |
| ------------ | ------------------------------------- |
| Codex        | `STORK_CODEX_PROBE_TIMEOUT_MS`        |
| Claude       | `STORK_CLAUDE_PROBE_TIMEOUT_MS`       |
| Grok Build   | `STORK_CURSOR_PROBE_TIMEOUT_MS`       |
| Antigravity  | `STORK_ANTIGRAVITY_PROBE_TIMEOUT_MS`  |
| Kiro         | `STORK_KIRO_PROBE_TIMEOUT_MS`         |
| fx           | `STORK_FX_PROBE_TIMEOUT_MS`           |
| Pi           | `STORK_PI_PROBE_TIMEOUT_MS`           |
| Muse Code    | `STORK_MUSE_PROBE_TIMEOUT_MS`         |
| OpenCode     | `STORK_OPENCODE_PROBE_TIMEOUT_MS`     |
| ACP Registry | `STORK_ACP_REGISTRY_PROBE_TIMEOUT_MS` |

## Next steps

- [User guide index](./README.md): overview of how Stork works.
- [Working with threads](./thread-sidebar.md): start tasks and organize parallel work.
- [Permission modes](./permission-modes.md): control when agents ask before acting.
- [Remote access](./remote-access.md): connect from another device.
- [Updating Stork](./updating.md): keep apps, servers, and providers up to date.
