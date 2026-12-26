import { T, useGT, useMessages } from "gt-react";
import {
  CalendarClockIcon,
  CheckIcon,
  CodeIcon,
  CpuIcon,
  FolderGit2Icon,
  FolderIcon,
  GitBranchIcon,
  LaptopIcon,
  ListChecksIcon,
  MessageSquareIcon,
  ServerIcon,
  TerminalIcon,
} from "@novnski/icons";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import {
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";
import { ThreadDetailsBlocks } from "../chat/ThreadDetailsBlocks";
import {
  isDefaultThreadDetailsOrder,
  isDefaultThreadDetailsVisibility,
  resolveThreadDetailsOrder,
  resolveThreadDetailsVisibility,
  RESET_THREAD_DETAILS_ITEMS,
  setThreadDetailsItem,
  THREAD_DETAILS_ITEMS,
  type ThreadDetailsBlockId,
} from "../chat/threadDetailsItems";
import { SettingResetButton } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

function PreviewRow(props: {
  readonly icon: ReactNode;
  readonly label: ReactNode;
  readonly trailing?: ReactNode;
  readonly inset?: boolean;
}) {
  return (
    <div
      data-thread-details-compact-rows=""
      className={cn(
        "flex h-6 items-center gap-2 text-xs text-foreground",
        props.inset ? "px-2.5" : "px-3",
      )}
    >
      <span className="flex shrink-0 text-muted-foreground" aria-hidden>
        {props.icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{props.label}</span>
      {props.trailing ? (
        <span className="flex shrink-0 items-center gap-1 text-2xs text-muted-foreground tabular-nums">
          {props.trailing}
        </span>
      ) : null}
    </div>
  );
}

export function ThreadDetailsItemsRow() {
  const gt = useGT();
  const m = useMessages();
  const searchableSetting = useSearchableSetting();
  const visibility = useClientSettings(resolveThreadDetailsVisibility);
  const order = useClientSettings(resolveThreadDetailsOrder);
  const rightPanelStyle = useClientSettings((settings) => settings.rightPanelStyle);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const isDefault =
    isDefaultThreadDetailsVisibility(visibility) && isDefaultThreadDetailsOrder(order);

  const previewBlocks: Readonly<Record<ThreadDetailsBlockId, ReactNode>> = {
    environment: visibility.environment ? (
      <PreviewRow inset icon={<LaptopIcon className="size-3.5" />} label={<T>MacBook Pro 16</T>} />
    ) : null,
    workspace: visibility.workspace ? (
      <PreviewRow inset icon={<FolderIcon className="size-3.5" />} label={<T>Local checkout</T>} />
    ) : null,
    openIn: visibility.openIn ? (
      <PreviewRow inset icon={<CodeIcon className="size-3.5" />} label={<T>Open in VS Code</T>} />
    ) : null,
    scripts: visibility.scripts ? (
      <PreviewRow inset icon={<TerminalIcon className="size-3.5" />} label={<T>dev · test</T>} />
    ) : null,
    branch: visibility.branch ? (
      <PreviewRow
        inset
        icon={<GitBranchIcon className="size-3.5" />}
        label={<T>main</T>}
        trailing={
          <span className="rounded-sm bg-muted px-1 py-0.5 font-mono text-2xs text-foreground/80">
            <T>#1842</T>
          </span>
        }
      />
    ) : null,
    git:
      visibility.gitActions || visibility.changes ? (
        <div className="py-1">
          {visibility.gitActions ? (
            <PreviewRow
              inset
              icon={<GitBranchIcon className="size-3.5" />}
              label={<T>Commit · Push</T>}
            />
          ) : null}
          {visibility.changes ? (
            <PreviewRow
              inset
              icon={<CodeIcon className="size-3.5" />}
              label={<T>Changes</T>}
              trailing={
                <>
                  <span className="text-diff-addition-foreground">+142</span>
                  <span className="text-diff-deletion-foreground">-28</span>
                </>
              }
            />
          ) : null}
        </div>
      ) : null,
    repositories: visibility.repositories ? (
      <PreviewRow inset icon={<FolderGit2Icon className="size-3.5" />} label={<T>acvila</T>} />
    ) : null,
    servers: visibility.servers ? (
      <div className="py-1.5">
        <PreviewRow icon={<ServerIcon className="size-3.5" />} label={<T>localhost:5173</T>} />
      </div>
    ) : null,
    automations: visibility.automations ? (
      <div className="py-1.5">
        <PreviewRow icon={<CalendarClockIcon className="size-3.5" />} label={<T>Nightly QA</T>} />
      </div>
    ) : null,
    relationships:
      visibility.lineage || visibility.sideChats ? (
        <div className="py-1.5">
          {visibility.lineage ? (
            <PreviewRow
              icon={<GitBranchIcon className="size-3.5" />}
              label={<T>Parent · 2 subagents</T>}
            />
          ) : null}
          {visibility.sideChats ? (
            <PreviewRow
              icon={<MessageSquareIcon className="size-3.5" />}
              label={<T>1 side chat</T>}
            />
          ) : null}
        </div>
      ) : null,
    tasks: visibility.tasks ? (
      <div className="py-1.5">
        <PreviewRow
          icon={<ListChecksIcon className="size-3.5" />}
          label={<T>3 of 4 tasks done</T>}
        />
      </div>
    ) : null,
    usage: visibility.usage ? (
      <div className="space-y-1 px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-2xs">
          <span className="font-medium text-foreground">
            <T>5-hour limit</T>
          </span>
          <span className="text-muted-foreground tabular-nums">
            {showUsed ? <T>72% used</T> : <T>28% left</T>}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${showUsed ? 72 : 28}%` }}
          />
        </div>
      </div>
    ) : null,
    context: visibility.context ? (
      <div className="space-y-1 px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-2xs">
          <span className="font-medium text-foreground">
            <T>Context window</T>
          </span>
          <span className="text-muted-foreground tabular-nums">
            <T>68k / 200k</T>
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 rounded-full bg-primary/80" />
        </div>
      </div>
    ) : null,
    machineLoad: visibility.machineLoad ? (
      <div className="py-1.5">
        <PreviewRow icon={<CpuIcon className="size-3.5" />} label={<T>CPU 18% · RAM 62%</T>} />
      </div>
    ) : null,
  };

  const hasAnyVisible = Object.values(previewBlocks).some((node) => node !== null);
  const settingMeta = searchableSetting("thread-details-items");

  return (
    <div
      id={settingMeta.id}
      tabIndex={-1}
      data-slot="settings-row"
      className="space-y-3 rounded-xl px-3 py-3 sm:px-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex min-h-5 items-center gap-1.5">
            <h3 className="min-w-0 text-sm font-medium text-foreground">{settingMeta.title}</h3>
            {isDefault ? null : (
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center">
                <SettingResetButton
                  ariaLabel={gt`Reset thread details to default`}
                  onClick={() => updateClientSettings(RESET_THREAD_DETAILS_ITEMS)}
                />
              </span>
            )}
          </div>
          <p className="max-w-2xl text-pretty text-xs leading-normal text-muted-foreground">
            {gt`Choose which items appear in the thread details card and drag them in the preview to reorder.`}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 rounded-xl border border-border/75 bg-background/70 p-4">
        <div
          aria-label={gt`Thread details card preview`}
          className={cn(
            "w-64 max-w-full overflow-hidden",
            rightPanelStyle === "card"
              ? "rounded-xl border border-border bg-card shadow-xs dark:shadow-details-card-dark in-[html[data-dark-surface=black]]:dark:shadow-none"
              : "rounded-lg border border-border/80 bg-background",
          )}
        >
          {rightPanelStyle === "card" ? (
            <div className="px-3 pt-2.5 pb-1 text-xs font-medium text-muted-foreground select-none">
              <T>Overview</T>
            </div>
          ) : null}
          {hasAnyVisible ? (
            <div className="py-1">
              <ThreadDetailsBlocks order={order} blocks={previewBlocks} />
            </div>
          ) : (
            <p className="px-3 py-4 text-center text-xs text-muted-foreground">
              <T>All items hidden</T>
            </p>
          )}
        </div>
        <p className="text-2xs text-muted-foreground">
          <T>Drag items in the preview to reorder.</T>
        </p>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          <T>Show in thread details</T>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {THREAD_DETAILS_ITEMS.map((item) => {
            const visible = visibility[item.id];
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={visible}
                onClick={() =>
                  updateClientSettings({
                    threadDetailsItems: setThreadDetailsItem(getClientSettings(), item, !visible),
                  })
                }
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  visible
                    ? "border-primary/45 bg-primary/10 text-foreground"
                    : "border-border/80 bg-transparent text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                )}
              >
                {visible ? (
                  <CheckIcon className="size-3 shrink-0 text-primary" aria-hidden />
                ) : null}
                <span>{m(item.label)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
