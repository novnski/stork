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
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppText as Text } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { tryOpenExternalUrl } from "../../lib/openExternalUrl";
import { appAtomRegistry } from "../../state/atom-registry";
import { serverEnvironment } from "../../state/server";
import { MatrixListRow } from "./components/EnvironmentMatrix";
import { SettingsSection } from "./components/SettingsSection";

const INITIAL_VISIBLE_CONNECTIONS = 8;

export function LinkMcpSection({
  environments,
  projectSelected,
}: {
  readonly environments: ReadonlyArray<ToolsEnvironment>;
  readonly projectSelected: boolean;
}) {
  const supported = environments.filter(
    (environment) => environment.online && environment.linkMcpSupported === true,
  );
  if (supported.length === 0) return null;
  const multiple = supported.length > 1;
  return (
    <>
      {supported.map((environment) => (
        <EnvironmentLinkCard
          key={environment.environmentId}
          environment={environment}
          named={multiple}
          projectSelected={projectSelected}
        />
      ))}
    </>
  );
}

function EnvironmentLinkCard({
  environment,
  named,
  projectSelected,
}: {
  readonly environment: ToolsEnvironment;
  readonly named: boolean;
  readonly projectSelected: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const read = environment.linkMcp;
  const locked =
    isManagedSettingPath(environment.policy, "mcpServers") ||
    isManagedSettingPath(environment.policy, "mcpServers.link");
  const canModify =
    environment.canManage && environment.canWriteSettings && !projectSelected && !locked;
  const title = named
    ? gt`Link MCP gateway · ${{ environment: environment.label }}`
    : gt`Link MCP gateway`;

  const refreshStatus = () => bumpLinkMcpRevision(appAtomRegistry, environment.environmentId);

  const showError = (heading: string, cause: unknown) => {
    Dialog.alert(heading, errorDisplayMessage(cause, m) ?? gt`The environment request failed.`);
  };

  const handleInstall = async () => {
    setBusyAction("install");
    const result = await runAtomCommand(appAtomRegistry, serverEnvironment.linkMcpInstall, {
      environmentId: environment.environmentId,
      input: { enableInAcvila: true },
    });
    setBusyAction(null);
    if (result._tag === "Failure") {
      showError(gt`Couldn't install Link`, result.cause);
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
      showError(gt`Couldn't start Link service`, result.cause);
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
      showError(enabled ? gt`Couldn't enable Link` : gt`Couldn't turn off Link`, result.cause);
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
        showError(gt`Couldn't sign in to ${{ server: connection.label }}`, result.cause);
        return;
      }
      if (result.value.authUrl !== undefined) {
        await tryOpenExternalUrl(result.value.authUrl);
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
      showError(gt`Couldn't refresh ${{ server: connection.label }}`, result.cause);
    }
  };

  if (read === undefined || (read.data === null && read.failure === null)) {
    return (
      <SettingsSection separated title={title}>
        <View
          accessibilityRole="progressbar"
          className="min-h-14 flex-row items-center gap-3 px-4 py-3"
        >
          <AppActivityIndicator size="small" />
          <Text textRole="body" className="flex-1 text-foreground-muted">
            {gt`Checking Link…`}
          </Text>
        </View>
      </SettingsSection>
    );
  }

  if (read.data === null && read.failure !== null) {
    return (
      <SettingsSection separated title={title}>
        <MatrixListRow
          title={gt`Couldn't check Link`}
          note={{
            tone: "muted",
            text: errorDisplayMessage(read.failure.error, m) ?? gt`The environment request failed.`,
          }}
          action={read.pending ? gt`Checking…` : gt`Try again`}
          disabled={read.pending}
          onPress={refreshStatus}
        />
      </SettingsSection>
    );
  }

  const status = read.data!;
  if (!status.installed) {
    return (
      <SettingsSection
        separated
        title={title}
        footer={gt`One MCP gateway for all your agents. Install Link so Acvila routes new MCP integrations through Link by default.`}
      >
        {environment.canManage ? (
          <ListActionRow
            icon="arrow.down.circle"
            label={busyAction === "install" ? gt`Installing Link…` : gt`Install & enable Link`}
            description={gt`Detects an existing Link setup or installs Link on this environment.`}
            loading={busyAction === "install"}
            disabled={!canModify || busyAction !== null}
            onPress={() => void handleInstall()}
          />
        ) : (
          <Text textRole="body" className="px-4 py-3 text-foreground-muted">
            {m(linkStatusHeadline(status))}
          </Text>
        )}
        <ListActionRow
          icon="arrow.clockwise"
          label={gt`Check again`}
          loading={read.pending}
          disabled={read.pending}
          onPress={refreshStatus}
        />
      </SettingsSection>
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
    <SettingsSection
      separated
      title={title}
      footer={
        status.enabledInAcvila
          ? gt`All agents on this environment receive Link automatically and add new MCP integrations to Link by default.`
          : gt`Turn Link on to share its configured MCP servers with every agent on this environment.`
      }
    >
      <ListToggleRow
        icon="link"
        label={gt`Link`}
        description={metaParts.join(" · ")}
        value={status.enabledInAcvila}
        disabled={!canModify || busyAction !== null}
        onValueChange={(next) => void handleToggle(next)}
      />
      {status.daemonStatus !== "running" && environment.canManage ? (
        <ListActionRow
          icon="play.fill"
          label={busyAction === "start" ? gt`Starting Link service…` : gt`Start Link service`}
          description={gt`Start the Link daemon to inspect connections and refresh sign-ins.`}
          loading={busyAction === "start"}
          disabled={busyAction !== null}
          onPress={() => void handleStartService()}
        />
      ) : null}
      {status.daemonStatus === "running" && status.connections.length === 0 ? (
        <Text textRole="footnote" className="px-4 py-3 text-foreground-muted">
          {gt`No MCP servers configured inside Link yet. Ask any agent to add one.`}
        </Text>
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
            ? gt`Working…`
            : needsSignIn
              ? gt`Sign in`
              : connection.canRefreshCatalog
                ? gt`Refresh`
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
        <ListActionRow
          label={showAll ? gt`Show fewer` : gt`Show ${{ count: hiddenCount }} more`}
          onPress={() => setShowAll((current) => !current)}
        />
      ) : null}
      <ListActionRow
        icon="arrow.clockwise"
        label={gt`Refresh Link status`}
        loading={read.pending}
        disabled={read.pending}
        onPress={refreshStatus}
      />
    </SettingsSection>
  );
}
