# CLI reference (`stork`)

The `stork` command runs and manages Stork servers, background services, remote access, threads, workflows, and diagnostics. Run `stork --help` or `stork <command> --help` for full flags.

See [Install Stork](./install.md#command-line) for installation (`curl -fsSL https://stork.codes/install.sh | sh`, `irm https://stork.codes/install.ps1 | iex`, or `npx t3@latest`).

## Running and connecting

| Command                        | Description                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `stork [path]` / `stork start` | Start a foreground server and open the web app (optionally in a project directory).                                                 |
| `stork serve`                  | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                        |
| `stork app [path]`             | Open a directory as a project/thread in the running desktop app.                                                                    |
| `stork up`                     | Interactive setup for remote access (Stork Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `stork connect`                | Manage Stork Connect (`stork connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                  |
| `stork status`                 | Show how other devices can reach this host (`--json`).                                                                              |
| `stork pair`                   | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                       |

## Background service and updates

| Command                  | Description                                                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stork service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `stork update [version]` | Update `stork` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                                 |
| `stork install`          | Install this version as the `stork` command. To install the background service, run `stork service install`.                                        |
| `stork uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.stork/userdata` and `service.env`).                                     |

## Threads, projects, and workflows

| Command          | Description                                                                                                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stork thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `settle`, `unsettle`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-t3-thread). |
| `stork project`  | Manage projects on the host (e.g. `stork project add <path> --track <folder>`).                                                                                                                                                                  |
| `stork workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                                           |

## Environments, auth, themes, and policy

| Command             | Description                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stork environment` | Name this environment on every device (`stork environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `stork auth`        | Manage pairing codes, sessions, and Stork Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                |
| `stork theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                      |
| `stork policy`      | Validate, inspect, sign, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`, `sign`).                                  |

## Diagnostics and maintenance

| Command               | Description                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `stork doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `stork browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `stork browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `stork trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `stork triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the Stork triage playbook.                 |
| `stork feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
