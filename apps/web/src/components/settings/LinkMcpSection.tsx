import {
  isLinkMcpSupported,
  linkAuthStateLabel,
  linkAuthStateTone,
  linkConnectionNeedsSignIn,
  linkConnectionSubtitle,
  linkInstallSourceLabel,
  linkServerCountLabel,
  linkStatusHeadline,
  linkSummaryCounts,
  linkToolCountLabel,
  type LinkMcpTone,
} from "@novnski/client-runtime/link-mcp";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { LinkMcpConnection } from "@novnski/contracts/linkMcp";
import { useAtomValue } from "@effect/atom-react";
import { T, useGT, useMessages } from "gt-react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  ExternalLinkIcon,
  Link2Icon,
  PlayIcon,
  RefreshCwIcon,
} from "@novnski/icons";
import { useState } from "react";

import { ensureLocalApi } from "../../localApi";
import { cn } from "../../lib/utils";
import { formatEnvironmentQueryError, useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";
import { toastManager } from "../ui/toast";
import { SettingsRow, SettingsSection } from "./settingsLayout";

const INITIAL_VISIBLE_CONNECTIONS = 8;

const LINK_GRID_ACTIONS =
  "@min-[42rem]/link-table:grid @min-[42rem]/link-table:grid-cols-[minmax(11rem,1.2fr)_minmax(0,1fr)_max-content_max-content_max-content]";
const LINK_GRID_READONLY =
  "@min-[42rem]/link-table:grid @min-[42rem]/link-table:grid-cols-[minmax(11rem,1.2fr)_minmax(0,1fr)_max-content_max-content]";
const LINK_SUBGRID_ROW =
  "@min-[42rem]/link-table:col-span-full @min-[42rem]/link-table:grid-cols-subgrid @min-[42rem]/link-table:gap-x-4";

const TONE_DOT_CLASSNAME: Readonly<Record<LinkMcpTone, string>> = {
  ready: "bg-emerald-500",
  muted: "bg-muted-foreground/40",
  warning: "bg-warning",
  error: "bg-destructive",
};

export function LinkMcpSection({
  environmentId,
  canManage,
  canEdit,
  editDisabledReason,
  lockedReason,
}: {
  readonly environmentId: EnvironmentId;
  readonly canManage: boolean;
  readonly canEdit: boolean;
  readonly editDisabledReason: string | undefined;
  readonly lockedReason: string | undefined;
}) {
  const supported = useAtomValue(serverEnvironment.configValueAtom(environmentId), (config) =>
    isLinkMcpSupported(config?.environment.capabilities),
  );
  if (!supported) return null;
  return (
    <LinkMcpSectionContent
      environmentId={environmentId}
      canManage={canManage}
      canEdit={canEdit}
      editDisabledReason={editDisabledReason}
      lockedReason={lockedReason}
    />
  );
}

function LinkMcpSectionContent({
  environmentId,
  canManage,
  canEdit,
  editDisabledReason,
  lockedReason,
}: {
  readonly environmentId: EnvironmentId;
  readonly canManage: boolean;
  readonly canEdit: boolean;
  readonly editDisabledReason: string | undefined;
  readonly lockedReason: string | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const query = useEnvironmentQuery(
    serverEnvironment.linkMcpStatus({ environmentId, input: {} }),
    m,
  );
  const installLink = useAtomCommand(serverEnvironment.linkMcpInstall, { reportFailure: false });
  const startService = useAtomCommand(serverEnvironment.linkMcpServiceStart, {
    reportFailure: false,
  });
  const setEnabled = useAtomCommand(serverEnvironment.linkMcpSetEnabled, { reportFailure: false });
  const refreshConnection = useAtomCommand(serverEnvironment.linkMcpRefreshConnection, {
    reportFailure: false,
  });
  const refreshAuth = useAtomCommand(serverEnvironment.linkMcpAuthRefresh, {
    reportFailure: false,
  });

  const [installing, setInstalling] = useState(false);
  const [startingService, setStartingService] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [busyAddress, setBusyAddress] = useState<string | null>(null);
  const [showAllConnections, setShowAllConnections] = useState(false);

  const canModify = canEdit && lockedReason === undefined;
  const blockedReason = lockedReason ?? editDisabledReason;

  const handleInstall = async () => {
    setInstalling(true);
    const result = await installLink({ environmentId, input: { enableInAcvila: true } });
    setInstalling(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't install Link`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`Link installed and enabled for agents`,
    });
  };

  const handleStartService = async () => {
    setStartingService(true);
    const result = await startService({ environmentId, input: {} });
    setStartingService(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't start Link service`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`Link service started`,
    });
  };

  const handleToggle = async (enabled: boolean) => {
    setToggling(true);
    const result = await setEnabled({ environmentId, input: { enabled } });
    setToggling(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: enabled ? gt`Couldn't enable Link` : gt`Couldn't turn off Link`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
    }
  };

  const handleRefreshConnection = async (connection: LinkMcpConnection) => {
    setBusyAddress(connection.address);
    const result = await refreshConnection({
      environmentId,
      input: { address: connection.address },
    });
    setBusyAddress(null);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't refresh ${{ server: connection.label }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: gt`Refreshed ${{ server: connection.label }}`,
    });
  };

  const handleAuthRefresh = async (connection: LinkMcpConnection) => {
    setBusyAddress(connection.address);
    const result = await refreshAuth({
      environmentId,
      input: { address: connection.address },
    });
    setBusyAddress(null);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Couldn't sign in to ${{ server: connection.label }}`,
        description: formatEnvironmentQueryError(result.cause, m),
      });
      return;
    }
    const { authUrl, refreshed } = result.value;
    if (authUrl !== undefined) {
      void ensureLocalApi().shell.openExternal(authUrl);
      toastManager.add({
        type: "info",
        title: gt`Opened sign-in for ${{ server: connection.label }}`,
        description: gt`Complete sign-in in your browser, then refresh Link status.`,
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: refreshed
        ? gt`Signed in to ${{ server: connection.label }}`
        : gt`Checked sign-in for ${{ server: connection.label }}`,
    });
  };

  const headerAction = (
    <Button
      size="sm"
      variant="ghost"
      disabled={query.isPending}
      aria-label={gt`Refresh Link status`}
      onClick={() => query.refresh()}
    >
      <RefreshCwIcon aria-hidden className={cn("size-3.5", query.isPending && "animate-spin")} />
      <T>Refresh</T>
    </Button>
  );

  if (query.data === null) {
    return (
      <SettingsSection
        id="link-mcp-gateway"
        title={gt`Link MCP gateway`}
        description={
          <T>
            Default MCP gateway for all agents. Detects your existing Link setup or installs Link on
            this environment.
          </T>
        }
        headerAction={headerAction}
      >
        {query.error === null ? (
          <SettingsRow
            title={
              <span className="inline-flex items-center gap-2">
                <Spinner size="sm" tone="muted" />
                <T>Checking Link…</T>
              </span>
            }
            role="status"
            aria-live="polite"
            aria-busy="true"
          />
        ) : (
          <SettingsRow
            title={<T>Couldn't check Link</T>}
            description={<span role="alert">{query.error}</span>}
            control={
              <Button variant="outline" size="sm" onClick={() => query.refresh()}>
                <T>Try again</T>
              </Button>
            }
          />
        )}
      </SettingsSection>
    );
  }

  const status = query.data;
  const counts = linkSummaryCounts(status);
  const statusTone: LinkMcpTone = !status.installed
    ? "muted"
    : status.daemonStatus !== "running"
      ? "warning"
      : status.enabledInAcvila
        ? "ready"
        : "muted";

  if (!status.installed) {
    return (
      <SettingsSection
        id="link-mcp-gateway"
        title={gt`Link MCP gateway`}
        description={
          <T>
            One MCP gateway for all your agents. New MCP integrations asked for in chat route
            through Link by default once enabled.
          </T>
        }
        headerAction={headerAction}
      >
        {blockedReason === undefined ? null : (
          <p className="px-4 py-2 text-xs text-muted-foreground first:rounded-t-xl">
            {blockedReason}
          </p>
        )}
        <SettingsRow
          title={
            <span className="flex items-center gap-2">
              <Link2Icon aria-hidden className="size-4 text-muted-foreground" />
              {/* oxlint-disable-next-line acvila/no-untranslated-copy -- product name */}
              <span>Link</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                <span aria-hidden className={cn("size-2 rounded-full", TONE_DOT_CLASSNAME.muted)} />
                {m(linkStatusHeadline(status))}
              </span>
            </span>
          }
          description={
            <T>
              Install Link automatically on this environment, or install mlink externally and click
              Refresh to detect your existing configuration.
            </T>
          }
          control={
            canManage ? (
              <Button
                size="sm"
                variant="default"
                disabled={!canModify || installing}
                aria-busy={installing}
                onClick={() => void handleInstall()}
              >
                {installing ? <Spinner size="sm" /> : <DownloadIcon aria-hidden />}
                {installing ? <T>Installing…</T> : <T>Install & enable</T>}
              </Button>
            ) : null
          }
        />
      </SettingsSection>
    );
  }

  const visibleConnections = showAllConnections
    ? status.connections
    : status.connections.slice(0, INITIAL_VISIBLE_CONNECTIONS);
  const hiddenCount = status.connections.length - visibleConnections.length;
  const metaParts: Array<string> = [];
  if (status.version !== undefined) metaParts.push(`v${status.version}`);
  if (status.installSource !== undefined)
    metaParts.push(m(linkInstallSourceLabel(status.installSource)));
  if (counts.serverCount > 0) metaParts.push(m(linkServerCountLabel(counts.serverCount)));
  if (counts.toolCount > 0) metaParts.push(m(linkToolCountLabel(counts.toolCount)));
  if (status.dataDir !== undefined) metaParts.push(status.dataDir);

  return (
    <SettingsSection
      id="link-mcp-gateway"
      title={gt`Link MCP gateway`}
      description={
        status.enabledInAcvila ? (
          <T>
            All agents in Acvila receive Link automatically and add new MCP integrations to Link by
            default.
          </T>
        ) : (
          <T>
            Link is installed on this environment. Turn it on to share its MCP servers with every
            agent in Acvila.
          </T>
        )
      }
      headerAction={headerAction}
    >
      {blockedReason === undefined ? null : (
        <p className="px-4 py-2 text-xs text-muted-foreground first:rounded-t-xl">
          {blockedReason}
        </p>
      )}
      <SettingsRow
        title={
          <span className="flex flex-wrap items-center gap-2">
            <Link2Icon aria-hidden className="size-4 text-muted-foreground" />
            {/* oxlint-disable-next-line acvila/no-untranslated-copy -- product name */}
            <span>Link</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              <span
                aria-hidden
                className={cn("size-2 shrink-0 rounded-full", TONE_DOT_CLASSNAME[statusTone])}
              />
              {m(linkStatusHeadline(status))}
            </span>
          </span>
        }
        description={
          metaParts.length > 0 ? (
            <span className="block break-all font-mono text-xs">{metaParts.join(" · ")}</span>
          ) : undefined
        }
        control={
          <div className="flex items-center gap-3">
            {status.daemonStatus !== "running" && canManage ? (
              <Button
                size="sm"
                variant="outline"
                disabled={startingService}
                aria-busy={startingService}
                onClick={() => void handleStartService()}
              >
                {startingService ? <Spinner size="sm" /> : <PlayIcon aria-hidden />}
                {startingService ? <T>Starting…</T> : <T>Start service</T>}
              </Button>
            ) : null}
            {canManage ? (
              <Switch
                checked={status.enabledInAcvila}
                disabled={!canModify || toggling}
                aria-label={gt`Enable Link MCP gateway for Acvila agents`}
                onCheckedChange={(checked) => void handleToggle(checked)}
              />
            ) : null}
          </div>
        }
      />

      {status.inspectError !== undefined ? (
        <div className="border-t border-border/50 px-4 py-2 text-xs text-muted-foreground">
          {status.inspectError}
        </div>
      ) : null}

      {status.daemonStatus !== "running" ? (
        <div className="border-t border-border/50 px-4 py-2.5 text-xs text-muted-foreground">
          <T>
            Start the Link service to inspect your configured MCP connections and manage sign-ins.
            Agents can still use Link via stdio.
          </T>
        </div>
      ) : status.connections.length === 0 ? (
        <div className="border-t border-border/50 px-4 py-2.5 text-xs text-muted-foreground">
          <T>
            No MCP servers configured inside Link yet. Ask any agent to add an MCP integration, or
            add one in Link.
          </T>
        </div>
      ) : (
        <div className="@container/link-table border-t border-border/50">
          <div className={canManage ? LINK_GRID_ACTIONS : LINK_GRID_READONLY}>
            <div
              aria-hidden
              className={cn(
                "hidden border-b border-border/50 px-4 py-2 text-xs font-normal text-muted-foreground/75 @min-[42rem]/link-table:grid @min-[42rem]/link-table:items-center",
                LINK_SUBGRID_ROW,
              )}
            >
              <span>
                <T context="table column heading for Link MCP connection name">Server in Link</T>
              </span>
              <span>
                <T context="table column heading for Link MCP connection host or transport">
                  Transport
                </T>
              </span>
              <span>
                <T context="table column heading for Link MCP connection tool count">Tools</T>
              </span>
              <span>
                <T context="table column heading for Link MCP connection auth status">Status</T>
              </span>
              {canManage ? <span /> : null}
            </div>
            {visibleConnections.map((connection, index) => {
              const tone = linkAuthStateTone(connection.authState);
              const subtitle = linkConnectionSubtitle(connection);
              const isBusy = busyAddress === connection.address;
              const needsSignIn = linkConnectionNeedsSignIn(connection);
              return (
                <div
                  key={connection.address}
                  className={cn(
                    "grid min-h-10 items-center gap-y-0.5 px-4 py-2 transition-colors last:rounded-b-xl hover:bg-muted/25 @min-[42rem]/link-table:py-1.5",
                    canManage ? "grid-cols-[minmax(0,1fr)_auto] gap-x-3" : "grid-cols-1",
                    LINK_SUBGRID_ROW,
                    index > 0 && "border-t border-border/50",
                  )}
                >
                  <div className="min-w-0">
                    <SharedTooltipTrigger
                      render={
                        <span className="block truncate text-sm leading-5 font-medium text-foreground" />
                      }
                      label={connection.address}
                      align="start"
                      variant="code"
                    >
                      {connection.label}
                    </SharedTooltipTrigger>
                  </div>

                  <div className="col-start-1 row-start-2 min-w-0 @min-[42rem]/link-table:col-start-2 @min-[42rem]/link-table:row-start-1">
                    <span className="block truncate font-mono text-xs leading-5 text-muted-foreground">
                      {subtitle}
                    </span>
                  </div>

                  <div className="hidden @min-[42rem]/link-table:block">
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {m(linkToolCountLabel(connection.toolCount))}
                    </span>
                  </div>

                  <div className="col-start-1 row-start-3 flex items-center gap-2 @min-[42rem]/link-table:col-start-4 @min-[42rem]/link-table:row-start-1">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        aria-hidden
                        className={cn("size-2 shrink-0 rounded-full", TONE_DOT_CLASSNAME[tone])}
                      />
                      <span>{m(linkAuthStateLabel(connection.authState))}</span>
                    </span>
                    <span className="text-xs text-muted-foreground @min-[42rem]/link-table:hidden">
                      · {m(linkToolCountLabel(connection.toolCount))}
                    </span>
                  </div>

                  {canManage ? (
                    <div className="col-start-2 row-span-3 row-start-1 flex items-center justify-end gap-1.5 @min-[42rem]/link-table:col-start-5 @min-[42rem]/link-table:row-span-1">
                      {needsSignIn ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          aria-busy={isBusy}
                          aria-label={gt`Sign in to ${{ server: connection.label }}`}
                          onClick={() => void handleAuthRefresh(connection)}
                        >
                          {isBusy ? <Spinner size="sm" /> : <ExternalLinkIcon aria-hidden />}
                          <T>Sign in</T>
                        </Button>
                      ) : null}
                      {connection.canRefreshCatalog ? (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label={gt`Refresh ${{ server: connection.label }}`}
                          onClick={() => void handleRefreshConnection(connection)}
                        >
                          <RefreshCwIcon
                            aria-hidden
                            className={cn("size-3.5", isBusy && "animate-spin")}
                          />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {status.connections.length > INITIAL_VISIBLE_CONNECTIONS ? (
            <div className="flex justify-center border-t border-border/50 px-4 py-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowAllConnections((current) => !current)}
              >
                {showAllConnections ? (
                  <>
                    <ChevronUpIcon aria-hidden />
                    <T>Show fewer</T>
                  </>
                ) : (
                  <>
                    <ChevronDownIcon aria-hidden />
                    {gt`Show ${{ count: hiddenCount }} more`}
                  </>
                )}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </SettingsSection>
  );
}
