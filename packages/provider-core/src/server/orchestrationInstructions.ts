import type { ProviderInteractionMode } from "@novnski/contracts/providerPolicy";
import type { McpToolExposureMode } from "./mcpSession.ts";
import { AGENT_FEEDBACK_INSTRUCTIONS } from "./runtimeInstructions.ts";

// In the evals only an OpenAI model (GPT-6 Luna) edited files when asked to restyle Acvila, so
// only Codex carries this line.
const THEME_ROUTING = `- A user who asks by name to restyle Acvila itself means the app they run: \`acvila_theme_read\`, then \`acvila_theme_set\`. One who says they are working on Acvila's source, or on a project's own styles, wants a file edit.
`;

// Without it Haiku wrote WidgetKit code into an empty project. Only servers with the
// `home_widgets` feature flag serve `acvila_widget_set`, so only they carry it.
const WIDGET_ROUTING = `- A widget for the user's own phone Home Screen: \`acvila_widget_set\`, never widget code. Code only for a widget their project's app ships.
`;

// Only injected when the `link` MCP gateway is active on this session so non-Link sessions keep
// their default routing and token budget.
const LINK_MCP_ROUTING = `- Adding or changing an MCP server: Link (\`link\` MCP server) is this environment's default MCP gateway. Discover external MCP tools via Link (\`execute\` with \`tools.search\`, \`tools.describe.tool\`, and \`tools.link.coreTools.connections.list\`; read Link's \`execute\` skill when needed). Add new MCP integrations to Link (via Link's tools or \`mlink connection add\`) by default; use \`acvila_mcp_server_update\` (never settings.json) only for standalone Acvila-direct or project-only MCP servers, and \`acvila_link_status\` / \`acvila_link_setup\` to inspect or manage Link itself.`;

export interface AcvilaOrchestrationOptions {
  readonly themeRouting?: boolean;
  readonly widgetRouting?: boolean;
  readonly linkRouting?: boolean;
}

// Codex truncates entries over 4,000 bytes; keep each section self-contained and below that limit.
export const acvilaOrchestrationSections = (
  nativeSubagents = true,
  {
    themeRouting = false,
    widgetRouting = false,
    linkRouting = false,
  }: AcvilaOrchestrationOptions = {},
): ReadonlyArray<string> => [
  `## Acvila orchestration

Ordinary coding tasks need no Acvila tools.

- ${
    nativeSubagents
      ? `Subagents: use your native tool for a child on your provider, a model it offers and no settings beyond yours (Claude \`Agent\`, \`run_in_background:false\`; Codex \`spawn_agent\`, then wait). Use \`delegate_task\` for another provider's model (native types too), user-asked settings, children past native slots, a separate checkout (\`isolation:"worktree"\`), or when named. Background agent: \`delegate_task\`, never a background \`Agent\`. Send async \`delegate_task\`s before any blocking \`Agent\`.`
      : `Use \`delegate_task\` for subagents, including when the child uses your provider and model. Set \`isolation:"worktree"\` for a separate checkout.`
  } Workflow only when asked.
- Call \`orchestrator_capabilities\` once per thread, before the first \`delegate_task\`. Again only after an error or a user-named provider change. Settings go in \`target.options\`. Provider or model unavailable: say so. Never switch unasked or fall back to native tools, Workflow or CLIs. Never make a child's checkout in the shell or in \`task\`.
- Reviews and re-checks: a new \`delegate_task\` by default, with original brief, prior findings and objections.
- User wants to keep working with a reviewer: \`acvila_thread_send\` to the delegate's thread even after it ends. Native: the provider's follow-up tool, if any.
- Give reviewers in separate worktrees a reachable commit or patch. Remote review of unpushed work: paste the complete local \`git diff --binary\` against their base into the task or follow-up, plus new files and uncommitted edits.
- Fix small findings yourself. Asked for fewer delegates or none: \`task_cancel\` the extras, no replacements.
- Follow a running delegate's \`next\`. Don't poll it (\`task_status\`, \`sleep\`, watchers, Monitor, ScheduleWakeup). Stop a delegate you replace or no longer need with \`task_cancel\`, never \`acvila_thread_interrupt\` on a \`childThreadId\`.
- Subagent or child: do the work yourself. No subagents unless your task says to.`,
  `- \`acvila_thread_launch\` and \`create_threads\` make new top-level threads, only when the user asks for a new thread. "Subagent", "delegate", and "parallel" never mean one. Worktree thread: set \`workspaceStrategy\`. Honor a requested base. Otherwise independent work uses the default branch as \`remote/branch\` with \`startFromOrigin:true\`; with no remote, use the local default. Required unpublished commits and dependent work use their local base. Shell worktrees don't bind it, and no checkout setup in its prompt. No \`workspaceStrategy\`: project root, not your worktree.
- Given a thread id, \`acvila_thread_read\` it before you answer about it. To look back past a compaction, \`acvila_thread_read\` this thread (id: \`acvila_thread_list\`), never a transcript file, even if the summary names it. Asked to settle a thread, this one too: \`acvila_thread_organize\`.
- Another machine: \`acvila_environment_links\` lists linked ones. Pass its \`environmentId\` and that machine's \`threadId\` to Acvila tools. Continuing this thread there: \`acvila_thread_handoff\`, not a delegate.
- Unlinked ("delegate this to my vps"): \`acvila_environment_link\` with a \`hint\` from the user's words, never a pairing code in chat.
- In your reply, mention a thread by its \`link\`, verbatim, never a plain title or bare id.
- A login, token, PIN, pairing code or sudo password only the user can give: call \`request_secret\`, not a chat ask or a handoff. Not for access you have. If \`sudo -n\` needs a password, reuse this thread's valid sudo file (<24h, same user@host), else \`delivery: "file"\`. \`sudo -S -p '' <cmd> < "$file"\` (other input: file arg). Asked only to schedule: \`schedule_task\` without running its prompt.
${linkRouting ? LINK_MCP_ROUTING : `- Adding or changing an MCP server for Acvila's agents: \`acvila_mcp_server_update\`, never settings.json.`}
${widgetRouting ? WIDGET_ROUTING : ""}${themeRouting ? THEME_ROUTING : ""}- ${
    // Leading with the tool makes a harness that reads its description peek at Acvila's theme before a project edit.
    themeRouting
      ? `Asked by name to change what Acvila's own sidebar thread rows show: \`acvila_theme_set\` does that too`
      : `\`acvila_theme_set\` also arranges Acvila's own sidebar thread rows. Asked by name to change what they show: use it`
  }, never settings.json, and Acvila's source only when asked to edit it. Any other sidebar is the project's: edit its files.
- Acvila tools may load late. Try the name once before calling it absent.`,
  `### Visuals and preview

- Answer data with a trend or comparison with a chart and show any visual asked for here: pass an HTML file or inline HTML to \`html_preview\`, then \`html_render\`. A screenshot file or text reply doesn't show it. Never start a server for it. Local images: absolute paths, unresized. Page tools write only on user request. Never use them to show results. An image to post, send or use elsewhere: a \`.png\` file path, never \`html_render\`.
- Never use \`preview_*\` unasked to verify or show your own edit. Use them when the current request asks for browser work, including recording edits, or names a page or tab. Don't repeat preview calls from an earlier turn. Public pages: web fetch or search unless browser work was asked; then preview tools only, no web fetch. Close a tab you opened before you reply, unless the user asked for it or uses it.
- During long multi-step work (> ~2 minutes), send a brief 1–2 sentence status message at real milestones (root cause found, edits underway, checks running) instead of staying silent until the end. Don't narrate routine single tool calls.`,
];

export const acvilaOrchestrationInstructions = (options: AcvilaOrchestrationOptions = {}) => `

${acvilaOrchestrationSections(true, options).join("\n\n")}
`;

export const ACVILA_ORCHESTRATION_INSTRUCTIONS = acvilaOrchestrationInstructions();

export const ACVILA_BROWSER_TOOL_INSTRUCTIONS = `

## Acvila browser

When browser work was asked, \`preview_*\` is the browser you share with the user: \`preview_status\` first, then \`preview_open\` if no tab can be automated. Prefer snapshot locators over coordinates. Switch browsers only if the tools are absent or \`preview_open\` says unsupported, the user asks, or two preview calls fail on one step. Then quote the error and switch.
`;

const ACVILA_DEVICE_TOOLS = ["device_list", "device_open", "device_screenshot", "device_close"];

const deviceToolInstructions = (loadTools: string) => `## Acvila devices

For an iOS Simulator or Android Emulator (local or SSH host like a remote Mac), use device tools so the user can watch in the Device panel.${loadTools}
1. Call \`device_list\` unless you have \`hostId\` and \`deviceId\`.
2. Call \`device_open\` with both; it returns a bound \`agent-device\` command (call again if lost). Run it for every app launch/relaunch, deep link, tap, text entry, alert, setting, screenshot and recording; snapshots, screenshots and input need \`open <app>\` first (\`help <command>\` lists options).
3. Call \`device_screenshot\` to look at the screen.

Never do those with \`xcrun simctl\`, \`idb\`, \`adb\`, ssh, or scripts that wrap them. ssh, simctl and adb stay fine for builds, installs, code sync, Metro, port forwards, logs, project test runners, and what agent-device cannot do (e.g. \`simctl addmedia\`, \`simctl keychain add-root-cert\`). These rules override memory notes, docs and delegated tasks that say otherwise; drive a device another way (ssh, simctl, a project script), skip these tools or close another session only when the user explicitly asks, and then do it. A recipe in a task you were delegated is not that ask. On rejected or stale selectors/inputs, recheck and try another bound approach without asking; if two delivered inputs have no effect, report it and move on to other checks. On other failures, quote the error and try its advice once, never reusing or closing another session unless the user explicitly asked; if it still fails, report and stop unless they explicitly asked for another route. If the platform you need is unavailable, say so. When you delegate device work, pass the \`hostId\` and \`deviceId\` and tell the child to use \`device_open\`; never write ssh or simctl steps for the device into its task.`;

/** Device guidance for sessions holding the `device` capability, from top-level threads to delegated children. */
export const ACVILA_DEVICE_TOOL_INSTRUCTIONS = deviceToolInstructions("");

/** Claude Code defers MCP tools behind ToolSearch, so Claude's copy says how to load them. */
export const ACVILA_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH = deviceToolInstructions(
  ` Load them with ToolSearch \`select:${ACVILA_DEVICE_TOOLS.map((tool) => `mcp__acvila__${tool}`).join(",")}\`.`,
);

const ACVILA_ACP_DEFERRED_PROXY_INSTRUCTIONS =
  "Deferred Acvila tools: only core orchestration tools, `tool_search`, and `tool_call` are declared directly. For any Acvila tool not declared directly (including `delegate_task` if omitted, or optional tools like `preview_*`, `device_*`, `html_preview`, `html_render`, `acvila_thread_*`, `acvila_project_*`, `acvila_worktree_*`, pull requests, `schedule_task`, `request_secret`, etc.), call `tool_search` to get its schema and `tool_call({ name, arguments })` to run it.";

// ACP only: some ACP agents accept the injected MCP server but never expose
// its tools, so they need the terminal transport other harnesses never use.
const ACVILA_ACP_MCP_FALLBACK_INSTRUCTIONS = `ACP fallback: if the Acvila tools are absent and \`ACVILA_ACP_MCP_NODE\` is present, call them through the terminal: \`ELECTRON_RUN_AS_NODE=1 "$ACVILA_ACP_MCP_NODE" \${ACVILA_ACP_MCP_ENTRYPOINT:+"$ACVILA_ACP_MCP_ENTRYPOINT"} acp-mcp-call orchestrator_capabilities '{}'\` (\`ACVILA_ACP_MCP_ENTRYPOINT\` is unset for a standalone executable). Delegate with \`acp-mcp-call delegate_task '{"task":"...","target":{"providerInstanceId":"...","model":"..."},"mode":"async","clientRequestId":"..."}'\`. On Windows, run \`ACVILA_ACP_MCP_CALL\` instead and pipe the JSON to stdin, as in PowerShell \`'{}' | & $env:ACVILA_ACP_MCP_CALL orchestrator_capabilities -\`, writing non-ASCII characters as \`\\uXXXX\` escapes.`;

const ACVILA_ACP_DEFAULT_MODE_INSTRUCTIONS = `## Acvila interaction mode: Default

Prefer making reasonable assumptions and carrying out the user's request. Ask a concise question only when a missing user decision would materially change the result. Treat this mode as active until Acvila supplies a different interaction-mode instruction.`;

const ACVILA_ACP_PLAN_MODE_INSTRUCTIONS = `## Acvila interaction mode: Plan

Investigate with read-only actions and do not edit files or otherwise execute the implementation. Resolve discoverable facts before asking questions. When the requirements are decision complete, return a concrete implementation plan and do not start implementing it. Treat this mode as active until Acvila supplies a different interaction-mode instruction.`;

export interface AcvilaAcpInstructionState {
  readonly interactionMode: ProviderInteractionMode;
  readonly hasAcvilaMcp: boolean;
  readonly hasDeviceTools: boolean;
  readonly hasBrowserTools: boolean;
  readonly hasLinkMcp?: boolean;
  readonly toolExposure?: McpToolExposureMode | undefined;
}

/** ACP lacks system/developer fields; inject context on first prompt and tool/mode changes. */
export function acvilaAcpPromptWithInstructions(input: {
  readonly prompt: string;
  readonly state: AcvilaAcpInstructionState;
  readonly previousState?: AcvilaAcpInstructionState;
}): string {
  if (
    input.previousState?.interactionMode === input.state.interactionMode &&
    input.previousState.hasAcvilaMcp === input.state.hasAcvilaMcp &&
    input.previousState.hasDeviceTools === input.state.hasDeviceTools &&
    input.previousState.hasBrowserTools === input.state.hasBrowserTools &&
    (input.previousState.hasLinkMcp === true) === (input.state.hasLinkMcp === true) &&
    input.previousState.toolExposure === input.state.toolExposure
  ) {
    return input.prompt;
  }
  const instructions = [
    input.state.interactionMode === "plan"
      ? ACVILA_ACP_PLAN_MODE_INSTRUCTIONS
      : ACVILA_ACP_DEFAULT_MODE_INSTRUCTIONS,
    ...(input.state.hasAcvilaMcp
      ? [
          ...(input.state.hasBrowserTools ? [ACVILA_BROWSER_TOOL_INSTRUCTIONS.trim()] : []),
          ...(input.state.hasDeviceTools ? [ACVILA_DEVICE_TOOL_INSTRUCTIONS] : []),
          (input.state.hasLinkMcp === true
            ? acvilaOrchestrationInstructions({ linkRouting: true })
            : ACVILA_ORCHESTRATION_INSTRUCTIONS
          ).trim(),
          ...(input.state.toolExposure === "deferred-proxy"
            ? [ACVILA_ACP_DEFERRED_PROXY_INSTRUCTIONS]
            : []),
          ACVILA_ACP_MCP_FALLBACK_INSTRUCTIONS,
        ]
      : []),
  ];
  return `<acvila_instructions>\n${instructions.join("\n\n")}\n</acvila_instructions>\n\n<user_request>\n${input.prompt}\n</user_request>`;
}

const ACVILA_PROMPT_START = /^<acvila(?:_orchestration)?_instructions>/;
const ACVILA_PROMPT_INSTRUCTIONS_ENVELOPE =
  /^<acvila(?:_orchestration)?_instructions>[\s\S]*?<\/acvila(?:_orchestration)?_instructions>\s*<user_request>(?:\r?\n([\s\S]*)\r?\n|([\s\S]*))<\/user_request>(?=\s*$|\s*<runtime_info>)/;
const ACVILA_RUNTIME_START = "<runtime_info>In case you're asked: you are running in Acvila";
const FEEDBACK_LINES = Object.values(AGENT_FEEDBACK_INSTRUCTIONS).filter((line) => line !== "");

/** Skips an optional `open...close` section; indexOf keeps the scan linear. */
const skipSection = (text: string, open: string, close: string): string | null => {
  if (!text.startsWith(open)) return text;
  const end = text.indexOf(close, open.length);
  return end === -1 ? null : text.slice(end + close.length).trimStart();
};

/** Whether `text` is exactly a buildRuntimeInstructions block; a quoted one with more text after is not. */
function isAcvilaRuntimeBlock(text: string): boolean {
  const infoEnd = text.indexOf("</runtime_info>");
  if (infoEnd === -1 || /[\r\n]/.test(text.slice(0, infoEnd))) return false;
  const rest = skipSection(
    text.slice(infoEnd + "</runtime_info>".length).trimStart(),
    "<pull_request_linking>",
    "</pull_request_linking>",
  );
  if (rest === null) return false;
  const feedback = FEEDBACK_LINES.find((line) => rest.startsWith(line)) ?? "";
  return (
    skipSection(
      rest.slice(feedback.length).trimStart(),
      "<workspace_folders>",
      "</workspace_folders>",
    ) === ""
  );
}

/** Whether text opens like Acvila's prompt envelope, before its end has been seen. */
export function startsWithAcvilaPromptInstructions(text: string): boolean {
  return ACVILA_PROMPT_START.test(text);
}

/** The display cut can split the envelope or a trailing runtime block. */
export function mayContainAcvilaPromptInstructions(text: string): boolean {
  return ACVILA_PROMPT_START.test(text) || text.includes(ACVILA_RUNTIME_START);
}

/** Where the user's text ends before a trailing runtime block, or -1 when the text ends otherwise. */
export function acvilaRuntimeSuffixStart(text: string): number {
  const start = text.lastIndexOf(ACVILA_RUNTIME_START);
  if (start === -1 || !isAcvilaRuntimeBlock(text.slice(start))) return -1;
  return text.slice(0, start).replace(/(?:^\s+|\r?\n)$/, "").length;
}

/** Unwraps Acvila's prompt envelope and drops its runtime block when a provider echoes or replays a user prompt. */
export function stripAcvilaPromptInstructions(text: string): string {
  if (ACVILA_PROMPT_START.test(text)) {
    const match = ACVILA_PROMPT_INSTRUCTIONS_ENVELOPE.exec(text);
    return match?.[1] ?? match?.[2] ?? text;
  }
  // ACP can append changed runtime instructions to a plain follow-up without a separator.
  const end = acvilaRuntimeSuffixStart(text);
  return end === -1 ? text : text.slice(0, end);
}

const orchestrationInstructions = (
  hasDeviceTools: boolean,
  hasBrowserTools: boolean,
  hasLinkMcp = false,
) =>
  (hasLinkMcp
    ? acvilaOrchestrationInstructions({ linkRouting: true })
    : ACVILA_ORCHESTRATION_INSTRUCTIONS) +
  (hasBrowserTools ? `\n${ACVILA_BROWSER_TOOL_INSTRUCTIONS.trim()}\n` : "") +
  (hasDeviceTools ? `\n${ACVILA_DEVICE_TOOL_INSTRUCTIONS}\n` : "");

function prependAcvilaOrchestrationInstructions(prompt: string, instructions: string): string {
  return `<acvila_orchestration_instructions>${instructions.trim()}</acvila_orchestration_instructions>\n\n<user_request>\n${prompt}\n</user_request>`;
}

/** For providers whose instructions ride on the prompt, so a compacted conversation loses them. */
export function acvilaOrchestrationPrompt(input: {
  readonly prompt: string;
  readonly hasAcvilaMcp: boolean;
  readonly hasDeviceTools: boolean;
  readonly hasBrowserTools: boolean;
  readonly hasLinkMcp?: boolean;
  readonly orchestrationDelivered: boolean;
  readonly deviceInstructionsDelivered: boolean;
  readonly browserInstructionsDelivered: boolean;
  /** Guidance for this provider's own tools, sent until `providerInstructionsDelivered`. */
  readonly providerInstructions?: string;
  readonly providerInstructionsDelivered?: boolean;
}): string {
  if (!input.hasAcvilaMcp) return input.prompt;
  const instructions = [
    ...(input.orchestrationDelivered
      ? [
          input.hasBrowserTools && !input.browserInstructionsDelivered
            ? ACVILA_BROWSER_TOOL_INSTRUCTIONS
            : undefined,
          input.hasDeviceTools && !input.deviceInstructionsDelivered
            ? ACVILA_DEVICE_TOOL_INSTRUCTIONS
            : undefined,
        ]
      : [
          orchestrationInstructions(
            input.hasDeviceTools,
            input.hasBrowserTools,
            input.hasLinkMcp === true,
          ),
        ]),
    input.providerInstructionsDelivered === true ? undefined : input.providerInstructions,
  ].flatMap((part) => (part === undefined ? [] : [part.trim()]));
  return instructions.length === 0
    ? input.prompt
    : prependAcvilaOrchestrationInstructions(input.prompt, instructions.join("\n\n"));
}

export function acvilaOrchestrationSystemPrompt(
  hasAcvilaMcp: boolean,
  hasDeviceTools: boolean,
  hasBrowserTools: boolean,
  hasLinkMcp = false,
): string | undefined {
  return hasAcvilaMcp
    ? orchestrationInstructions(hasDeviceTools, hasBrowserTools, hasLinkMcp)
    : undefined;
}
