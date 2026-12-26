import { errorDisplayMessage } from "@novnski/client-runtime/errors";
import {
  bumpLinkMcpRevision,
  linkAuthStateLabel,
  linkAuthStateTone,
  linkConnectionNeedsSignIn,
  linkConnectionSubtitle,
  linkInstallSourceLabel,
  linkServerCountLabel,
  linkStatusHeadline,
  linkSummaryCounts,
  linkToolCountLabel,
} from "@novnski/client-runtime/link-mcp";
import { runAtomCommand } from "@novnski/client-runtime/state/runtime";
import type { ToolsEnvironment } from "@novnski/client-runtime/tools-matrix";
import type { LinkMcpConnection } from "@novnski/contracts/linkMcp";
import { isManagedSettingPath } from "@novnski/contracts/managedPolicy";
import { msg } from "gt-i18n";
import { useState } from "react";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import { acvilaPlatform } from "../../platform/native.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment } from "../../state/server.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { showAlert } from "../../ui/uikit.ts";
import { ActionRow, ToggleRow } from "./controls.tsx";
import { MatrixListRow } from "./EnvironmentMatrix.tsx";

const INITIAL_VISIBLE_CONNECTIONS = 8;

export function EnvironmentLinkCard(props: {
  readonly environment: ToolsEnvironment;
  readonly named: boolean;
  readonly projectSelected: boolean;
}) {
  const m = useMessages();
  const { environment, named, projectSelected } = props;
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const read = environment.linkMcp;
  const locked =
    isManagedSettingPath(environment.policy, "mcpServers") ||
    isManagedSettingPath(environment.policy, "mcpServers.link");
  const canModify =
    environment.canManage && environment.canWriteSettings && !projectSelected && !locked;
  const title = named
    ? m(msg`Link MCP gateway · ${{ environment: environment.label }}`)
    : m(msg("Link MCP gateway"));

  const refreshStatus = () => bumpLinkMcpRevision(appAtomRegistry, environment.environmentId);

  const reportError = (heading: string, cause: unknown) => {
    void showAlert(
      heading,
      errorDisplayMessage(cause, mNow) ?? mNow(msg("The environment request failed.")),
    );
  };

  const handleInstall = async () => {
    setBusyAction("install");
    const result = await runAtomCommand(appAtomRegistry, serverEnvironment.linkMcpInstall, {
      environmentId: environment.environmentId,
      input: { enableInAcvila: true },
    });
    setBusyAction(null);
    if (result._tag === "Failure") {
      reportError(mNow(msg("Couldn't install Link")), result.cause);
    }
  };

  const handleStartService = async () => {
    setBusyAction("start");
    const result = await runAtomCommand(appAtomRegistry, serverEnvironment.linkMcpServiceStart, {
      environmentId: environment.environmentId,
      input: {},
    });
    setBusyAction(null);
    if (result._tag === "Failure") {
      reportError(mNow(msg("Couldn't start Link service")), result.cause);
    }
  };

  const handleToggle = async (enabled: boolean) => {
    setBusyAction("toggle");
    const result = await runAtomCommand(appAtomRegistry, serverEnvironment.linkMcpSetEnabled, {
      environmentId: environment.environmentId,
      input: { enabled },
    });
    setBusyAction(null);
    if (result._tag === "Failure") {
      reportError(
        enabled ? mNow(msg("Couldn't enable Link")) : mNow(msg("Couldn't turn off Link")),
        result.cause,
      );
    }
  };

  const handleConnectionPress = async (connection: LinkMcpConnection) => {
    if (!environment.canManage || busyAction !== null) return;
    if (linkConnectionNeedsSignIn(connection)) {
      setBusyAction(connection.address);
      const result = await runAtomCommand(appAtomRegistry, serverEnvironment.linkMcpAuthRefresh, {
        environmentId: environment.environmentId,
        input: { address: connection.address },
      });
      setBusyAction(null);
      if (result._tag === "Failure") {
        reportError(mNow(msg`Couldn't sign in to ${{ server: connection.label }}`), result.cause);
        return;
      }
      if (result.value.authUrl !== undefined) {
        await acvilaPlatform().openURL(result.value.authUrl);
      }
      return;
    }
    if (!connection.canRefreshCatalog) return;
    setBusyAction(connection.address);
    const result = await runAtomCommand(
      appAtomRegistry,
      serverEnvironment.linkMcpRefreshConnection,
      { environmentId: environment.environmentId, input: { address: connection.address } },
    );
    setBusyAction(null);
    if (result._tag === "Failure") {
      reportError(mNow(msg`Couldn't refresh ${{ server: connection.label }}`), result.cause);
    }
  };

  if (read === undefined || (read.data === null && read.failure === null)) {
    return (
      <GroupedSection separated title={title}>
        <MatrixListRow key="loading" dimmed title={m(msg("Checking Link…"))} />
      </GroupedSection>
    );
  }

  if (read.data === null && read.failure !== null) {
    return (
      <GroupedSection separated title={title}>
        <MatrixListRow
          key="error"
          title={m(msg("Couldn't check Link"))}
          note={{
            tone: "muted",
            text:
              errorDisplayMessage(read.failure.error, m) ??
              m(msg("The environment request failed.")),
          }}
          action={read.pending ? m(msg("Checking…")) : m(msg("Try again"))}
          disabled={read.pending}
          onPress={refreshStatus}
        />
      </GroupedSection>
    );
  }

  const status = read.data!;
  if (!status.installed) {
    return (
      <GroupedSection
        separated
        title={title}
        footer={m(
          msg(
            "One MCP gateway for all your agents. Install Link so Acvila routes new MCP integrations through Link by default.",
          ),
        )}
      >
        {environment.canManage ? (
          <ActionRow
            key="install"
            icon="arrow.down.circle"
            title={m(msg("Install & enable Link"))}
            busyTitle={m(msg("Installing Link…"))}
            busy={busyAction === "install"}
            disabled={!canModify || busyAction !== null}
            onPress={() => void handleInstall()}
          />
        ) : (
          <MatrixListRow key="not-installed" dimmed title={m(linkStatusHeadline(status))} />
        )}
        <ActionRow
          key="recheck"
          icon="arrow.clockwise"
          title={m(msg("Check again"))}
          busy={read.pending}
          disabled={read.pending}
          onPress={refreshStatus}
        />
      </GroupedSection>
    );
  }

  const counts = linkSummaryCounts(status);
  const metaParts: Array<string> = [m(linkStatusHeadline(status))];
  if (status.version !== undefined) metaParts.push(`v${status.version}`);
  if (status.installSource !== undefined)
    metaParts.push(m(linkInstallSourceLabel(status.installSource)));
  if (counts.serverCount > 0) metaParts.push(m(linkServerCountLabel(counts.serverCount)));
  if (counts.toolCount > 0) metaParts.push(m(linkToolCountLabel(counts.toolCount)));
  const visibleConnections = showAll
    ? status.connections
    : status.connections.slice(0, INITIAL_VISIBLE_CONNECTIONS);
  const hiddenCount = status.connections.length - visibleConnections.length;

  return (
    <GroupedSection
      separated
      title={title}
      footer={
        status.enabledInAcvila
          ? m(
              msg(
                "All agents on this environment receive Link automatically and add new MCP integrations to Link by default.",
              ),
            )
          : m(
              msg(
                "Turn Link on to share its configured MCP servers with every agent on this environment.",
              ),
            )
      }
    >
      <ToggleRow
        key="toggle"
        title={m(msg("Link"))}
        description={metaParts.join(" · ")}
        value={status.enabledInAcvila}
        disabled={!canModify || busyAction !== null}
        onChange={(next) => void handleToggle(next)}
      />
      {status.daemonStatus !== "running" && environment.canManage ? (
        <ActionRow
          key="start"
          icon="play.fill"
          title={m(msg("Start Link service"))}
          busyTitle={m(msg("Starting Link service…"))}
          busy={busyAction === "start"}
          disabled={busyAction !== null}
          onPress={() => void handleStartService()}
        />
      ) : null}
      {status.daemonStatus === "running" && status.connections.length === 0 ? (
        <MatrixListRow
          key="empty"
          dimmed
          title={m(msg("No MCP servers configured inside Link yet. Ask any agent to add one."))}
        />
      ) : null}
      {visibleConnections.map((connection) => {
        const tone = linkAuthStateTone(connection.authState);
        const needsSignIn = linkConnectionNeedsSignIn(connection);
        const subtitle = linkConnectionSubtitle(connection);
        const detail = [
          m(linkAuthStateLabel(connection.authState)),
          m(linkToolCountLabel(connection.toolCount)),
          ...(subtitle.length > 0 ? [subtitle] : []),
        ].join(" · ");
        const isBusy = busyAction === connection.address;
        const actionLabel = !environment.canManage
          ? undefined
          : isBusy
            ? m(msg("Working…"))
            : needsSignIn
              ? m(msg("Sign in"))
              : connection.canRefreshCatalog
                ? m(msg("Refresh"))
                : undefined;
        return (
          <MatrixListRow
            key={connection.address}
            title={connection.label}
            note={{
              tone: tone === "warning" ? "warning" : tone === "error" ? "danger" : "muted",
              text: detail,
            }}
            {...(actionLabel === undefined
              ? {}
              : {
                  action: actionLabel,
                  disabled: busyAction !== null,
                  onPress: () => void handleConnectionPress(connection),
                })}
          />
        );
      })}
      {hiddenCount > 0 || showAll ? (
        <ActionRow
          key="more"
          icon={showAll ? "chevron.up" : "chevron.down"}
          title={showAll ? m(msg("Show fewer")) : m(msg`Show ${{ count: hiddenCount }} more`)}
          onPress={() => setShowAll((current) => !current)}
        />
      ) : null}
      <ActionRow
        key="refresh"
        icon="arrow.clockwise"
        title={m(msg("Refresh Link status"))}
        busy={read.pending}
        disabled={read.pending}
        onPress={refreshStatus}
      />
    </GroupedSection>
  );
}
