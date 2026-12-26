# Outside agents

Connect Codex, Claude Code or another OAuth-capable MCP client to Acvila. You can read projects and conversations, run work with configured providers and follow its progress.

## Acvila plugin for Codex

Start Acvila on the same machine as Codex. The [plugin](../../plugins/acvila/) connects to `http://127.0.0.1:3773/mcp`. Check that this is your Acvila server before signing in. If you use another port or a remote HTTPS server, change the URL in [the plugin configuration](../../plugins/acvila/.mcp.json) in a local copy before installing.

From the repository root, run

```sh
codex plugin marketplace add "$PWD"
codex plugin add acvila@acvila-tools
codex mcp login acvila
```

For the local desktop app, click **Connect** in Acvila to give Codex Full access. The browser finishes sign-in automatically. Only confirm a request you started. This allows Codex to read all projects, run commands, change files and delete threads.

Remote hosts, headless servers and machines with a lower managed permission limit use the browser approval page. If it asks for a code, open **Settings → Sharing & access → Authorized clients → Create link** in Acvila and paste the one-time pairing code into the approval page. Never send the code in a chat.

Open a new Codex chat and try one of these requests.

- “Use Acvila to show my projects and available Antigravity models.”
- “Start an Antigravity thread in my website project to review the checkout flow. Ask it to split the review among five managed subagents using the same model. Show me their links.”
- “Open a side chat on that thread and ask which changes are safe to release.”
- “Read the five reviews, stop just the third reviewer and summarize the others.”

To check the installation, run `codex plugin list --marketplace acvila-tools`. To disconnect, revoke the client in **Sharing & access** and run `codex plugin remove acvila@acvila-tools`.

## Other MCP clients

The endpoint is the server's origin followed by `/mcp`. Use loopback on this computer or HTTPS on a reachable host. A cloud client cannot reach the loopback address on your computer. [Linked environments](./remote-access.md#link-another-environment) let one connection reach other machines.

- **Claude Code**:
  ```sh
  claude mcp add --transport http acvila https://<environment-address>/mcp
  claude mcp login acvila   # add --no-browser on headless hosts
  ```
- **Codex**:
  ```sh
  codex mcp add acvila --url https://<environment-address>/mcp
  codex mcp login acvila    # add --no-browser on headless hosts
  ```
- **ChatGPT / other OAuth MCP clients**: Add a custom remote MCP server pointing to `https://<environment-address>/mcp` with **OAuth** authentication (no client ID or secret needed).

## Approve access and permissions

When the browser asks you to choose permissions, approve with an authorized browser session or a one-time pairing code from **Settings → Sharing & access** or `acvila auth pairing create`.

- **Read only**: Inspect projects, threads, providers, and models.
- **Supervised → Full access**: Also launch, message, and stop threads up to the granted permission mode. Managing [workflow runs](./workflows.md) or using approval-skipping agent modes requires **Full access** (or your policy's maximum mode).
- Sign-ins last **30 days**; revoke anytime in **Settings → Sharing & access**.

## Available tools and limits

Tools that act as a running Acvila thread (`delegate_task`, `create_threads`, `request_secret`, `html_render`, `preview_*`, `device_*`, `acvila_worktree_handoff`) only work for agents running **inside** Acvila.

- Use `acvila_thread_launch` + `acvila_thread_wait` / `acvila_thread_read` to run and follow work.
- To start a managed subagent directly, read the parent's active run and pass it to `acvila_thread_delegate` as `parentRunId` with `parentThreadId`, a distinct `clientRequestId`, the task and optional provider and model. It runs on the parent's machine. For an idle thread, send it a message asking it to delegate.
- Find children with `acvila_thread_list` using `allProjects: true` and `parentThreadId`. This includes side chats. To create one, use `acvila_thread_transfer` with `action: "side_chat"` and send the question to the returned `targetThreadId`.
- Read and message managed children by thread ID. [Provider-native children](./subagents.md) are read-only. Send instructions to their parent.
- Use `acvila_thread_interrupt` with `stop: true` to stop a thread and its delegated work. Use `acvila_thread_organize` to archive or unarchive. Deletion with `acvila_thread_delete` requires a direct Full access connection and removes the thread, its side chats and nested subagents.
- If a launch reply is lost, call `acvila_thread_list` from the same session with the original `clientRequestId`, project and environment. Use `allProjects: true` for Scratch. An empty list can mean the launch is still in flight. Retrying `acvila_thread_launch` can start work if the first request never arrived.
- Pass `projectId` or `threadId` explicitly (or `allProjects: true` on `acvila_thread_list`).
- **MCP Events (`io.modelcontextprotocol/events`)**: Bots can poll, stream, or subscribe via HTTPS webhooks (up to 1-hour leases; latest 1,000 milestones buffered in memory) for turn, approval, guest, PR watch, and workflow events. For local webhook testing, set `ACVILA_MCP_WEBHOOK_ALLOWED_HOSTS=localhost,127.0.0.1` on the server.

## Host scripts (`acvila thread`)

On the server machine itself, drive threads directly without OAuth:

```sh
id=$(acvila thread start . "Find why the tests are slow")
acvila thread send "$id" "Now fix it" --wait
acvila thread send "$id" "Start over: review the diff" --fresh
acvila thread show "$id"
acvila thread configure "$id" --provider codex --model gpt-5.5
acvila thread settle "$id"
acvila thread list
```

- Pass `--worktree <base-branch>`, `--title` / `--generate-title`, `--provider <id> --model <slug>`, `--option id=value` (e.g. `reasoningEffort=high` for Codex, `effort=high` for Claude), or `-` to read the prompt from stdin.
- `--wait` prints the reply and exits `1` on failure/stop or `2` when waiting for user input. Add `--json` for structured output including the thread ID.
- `acvila thread configure` prints a thread's provider and model. With `--provider` and `--model` (and `--option`), it saves them right away, as the `acvila_thread_configure` tool does. A running turn keeps its model, and the next turn uses the new one. A running turn blocks a provider change.
- To start a fresh provider session in the same thread, pass `--fresh` to `acvila thread send`. The composer's `/clear` does not work here: `acvila thread send` passes it to the provider as ordinary message text.
- `acvila thread list` shows a thread that asked a question as `needs input`. `acvila thread send` answers that question instead of queuing a new turn. With `--fresh` it exits with an error until the question is answered.
- `acvila thread settle` moves a finished thread out of the active list, as Settle does in the app. A new message brings it back, or run `acvila thread unsettle`.
- `acvila thread show --json` gives each message `createdBy` (`user`, `agent`, or `system`), `creationSource`, and `senderThreadId`. `creationSource` records how the message reached the thread (`web`, `mobile`, `mcp`, `provider`, or `server`). For messages sent from the composer, the web and desktop apps use `web` and the mobile app uses `mobile`. The Nitro mobile trial uses `mobile` for new chats and `web` for follow-ups. `mcp` covers sends from another thread, an outside agent, or a `acvila thread` command. A person's answer to an agent's question can have `creationSource` set to `server`. A `null` `createdBy` or `creationSource` means that detail is unknown. A `null` `senderThreadId` means no thread on this machine is recorded as the sender. A sender on a linked machine is not shown.
