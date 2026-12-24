import type { ExecutionEnvironmentCapabilities } from "@novnski/contracts/environment";
import type {
  LinkMcpAuthState,
  LinkMcpConnection,
  LinkMcpInstallSource,
  LinkMcpStatus,
} from "@novnski/contracts/linkMcp";
import { msg, part, plural, type Msg } from "gt-i18n";

export { bumpLinkMcpRevision } from "./state/mcpGatewayRevision.ts";

export type LinkMcpTone = "ready" | "warning" | "muted" | "error";

export function isLinkMcpSupported(
  capabilities: ExecutionEnvironmentCapabilities | undefined,
): boolean {
  return capabilities?.linkMcp === true;
}

export function linkAuthStateTone(state: LinkMcpAuthState): LinkMcpTone {
  switch (state) {
    case "connected":
      return "ready";
    case "expired":
    case "pending":
      return "warning";
    case "unavailable":
    case "unknown":
      return "muted";
  }
}

export function linkAuthStateLabel(state: LinkMcpAuthState): string | Msg {
  switch (state) {
    case "connected":
      return msg({ context: "Link MCP connection status" })`Connected`;
    case "expired":
      return msg({ context: "Link MCP connection status" })`Sign-in expired`;
    case "pending":
      return msg({ context: "Link MCP connection status" })`Waiting for sign-in`;
    case "unavailable":
      return msg({ context: "Link MCP connection status" })`Unavailable`;
    case "unknown":
      return msg({ context: "Link MCP connection status" })`Unknown`;
  }
}

export function linkInstallSourceLabel(source: LinkMcpInstallSource): string | Msg {
  return source === "managed" ? msg("Installed by Acvila") : msg("Detected on this machine");
}

export function linkToolCountLabel(count: number): string | Msg {
  return msg`${plural({ count }, { one: part`${{ count }} tool`, other: part`${{ count }} tools` })}`;
}

export function linkServerCountLabel(count: number): string | Msg {
  return msg`${plural({ count }, { one: part`${{ count }} MCP server`, other: part`${{ count }} MCP servers` })}`;
}

export function linkSummaryCounts(status: LinkMcpStatus): {
  readonly serverCount: number;
  readonly toolCount: number;
  readonly expiredCount: number;
} {
  const serverCount = status.connections.length;
  const toolCount =
    status.toolsCount > 0
      ? status.toolsCount
      : status.connections.reduce((sum, entry) => sum + entry.toolCount, 0);
  const expiredCount = status.connections.filter(
    (entry) => entry.authState === "expired" || entry.authState === "pending",
  ).length;
  return { serverCount, toolCount, expiredCount };
}

export function linkStatusHeadline(status: LinkMcpStatus): string | Msg {
  if (!status.installed) {
    return msg("Not installed");
  }
  if (status.daemonStatus !== "running") {
    return status.enabledInAcvila
      ? msg("Active for agents · Service stopped")
      : msg("Installed · Service stopped");
  }
  return status.enabledInAcvila
    ? msg("Default MCP gateway · Active for all agents")
    : msg("Installed · Off in Acvila");
}

export function linkConnectionSubtitle(connection: LinkMcpConnection): string {
  const parts: Array<string> = [];
  if (connection.host !== undefined && connection.host.length > 0) {
    parts.push(connection.host);
  } else if (connection.transport.length > 0) {
    parts.push(connection.transport === "remote" ? "HTTP" : connection.transport);
  }
  if (
    connection.scope !== undefined &&
    connection.scope.length > 0 &&
    connection.scope !== "Unscoped"
  ) {
    parts.push(connection.scope);
  }
  return parts.join(" · ");
}

export function linkConnectionNeedsSignIn(connection: LinkMcpConnection): boolean {
  return (
    connection.canRefreshAuth &&
    (connection.authState === "expired" || connection.authState === "pending")
  );
}
