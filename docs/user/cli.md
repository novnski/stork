# CLI reference (`acvila`)

The `acvila` command runs and manages Acvila servers, background services, remote access, threads, workflows, and diagnostics. Run `acvila --help` or `acvila <command> --help` for full flags.

See [Install Acvila](./install.md#command-line) for installation (`curl -fsSL https://raw.githubusercontent.com/novnski/acvila/main/scripts/install.sh | sh`, `irm https://raw.githubusercontent.com/novnski/acvila/main/scripts/install.ps1 | iex`, or `npx acvila@latest`).

## Running and connecting

| Command                          | Description                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `acvila [path]` / `acvila start` | Start a foreground server and open the web app (optionally in a project directory).                                                  |
| `acvila serve`                   | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                         |
| `acvila app [path]`              | Open a directory as a project/thread in the running desktop app.                                                                     |
| `acvila up`                      | Interactive setup for remote access (Acvila Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `acvila connect`                 | Manage Acvila Connect (`acvila connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                 |
| `acvila status`                  | Show how other devices can reach this host (`--json`).                                                                               |
| `acvila pair`                    | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                        |

## Background service and updates

| Command                   | Description                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `acvila service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `acvila update [version]` | Update `acvila` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                                |
| `acvila install`          | Install this version as the `acvila` command. To install the background service, run `acvila service install`.                                      |
| `acvila uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.acvila/userdata` and `service.env`).                                    |

## Threads, projects, and workflows

| Command           | Description                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `acvila thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `settle`, `unsettle`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-acvila-thread). |
| `acvila project`  | Manage projects on the host (e.g. `acvila project add <path> --track <folder>`).                                                                                                                                                                     |
| `acvila workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                                               |

## Environments, auth, themes, and policy

| Command              | Description                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `acvila environment` | Name this environment on every device (`acvila environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `acvila auth`        | Manage pairing codes, sessions, and Acvila Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                |
| `acvila theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                       |
| `acvila policy`      | Validate, inspect, sign, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`, `sign`).                                   |

## Diagnostics and maintenance

| Command                | Description                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `acvila doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `acvila browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `acvila browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `acvila trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `acvila triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the Acvila triage playbook.                |
| `acvila feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
