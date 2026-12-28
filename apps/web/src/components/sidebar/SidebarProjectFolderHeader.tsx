import type { EnvironmentThreadShell } from "@novnski/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { groupIconFallbacks } from "@novnski/client-runtime/state/project-grouping";
import type { ContextMenuSource } from "@novnski/contracts/ipc";
import {
  ChevronRightIcon,
  EllipsisIcon,
  FolderIcon,
  GitBranchIcon,
  MessageCircleIcon,
  PinIcon,
  PlusIcon,
} from "@novnski/icons";
import { msg, part, plural, T, useGT, useMessages, Var } from "gt-react";
import { memo, useState } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { contextMenuSourceOf } from "../../contextMenuSource";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";
import { resolveSidebarFolderDot, resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ProjectFavicon } from "../ProjectFavicon";
import { ThreadHoverCardTrigger } from "../ThreadHoverCard";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const PROJECT_DRAG_TYPE = "application/x-acvila-project-folder";

const FOLDER_DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  unread: "bg-success",
  working: "bg-info",
} as const;

const FOLDER_DOT_LABEL = {
  attention: msg({ context: "project folder status, read after its name" })`, needs you`,
  failed: msg({ context: "project folder status, read after its name" })`, failed`,
  unread: msg({ context: "project folder status, read after its name" })`, done`,
  working: msg({ context: "project folder status, read after its name" })`, working`,
} as const;

function folderSection(group: SidebarProjectSnapshot) {
  return group.archived ? "archived" : group.pinned ? "pinned" : "open";
}

function formatWorkspacePath(workspaceRoot: string): string {
  const macHome = /^\/Users\/[^/]+(\/.*)?$/.exec(workspaceRoot);
  if (macHome) return `~${macHome[1] ?? ""}`;
  const linuxHome = /^\/home\/[^/]+(\/.*)?$/.exec(workspaceRoot);
  if (linuxHome) return `~${linuxHome[1] ?? ""}`;
  return workspaceRoot;
}

function formatRepositorySlug(canonicalKey: string): string {
  return canonicalKey
    .replace(/^[a-z]+:\/\//i, "")
    .replace(/^[^/]+\//, "")
    .replace(/\.git$/i, "");
}

/** The folder's sidebar tree row; its thread rows name it as their parent. */
export function sidebarFolderRowId(projectKey: string) {
  return `folder:${projectKey}`;
}

/**
 * A project folder in the boring sidebar. Clicking toggles collapse; trailing `...`
 * opens the project context menu and `+` starts a new thread in the project.
 */
export const SidebarProjectFolderHeader = memo(function SidebarProjectFolderHeader(props: {
  group: SidebarProjectSnapshot;
  collapsed: boolean;
  visibleThreads?: readonly EnvironmentThreadShell[];
  hiddenThreads: readonly EnvironmentThreadShell[];
  onDragProject: ((key: string | null) => void) | undefined;
  draggedProject: SidebarProjectSnapshot | undefined;
  onDropProject: (group: SidebarProjectSnapshot) => void;
  onToggle: (group: SidebarProjectSnapshot) => void;
  onNewThread: (group: SidebarProjectSnapshot) => void;
  onContextMenu: (
    group: SidebarProjectSnapshot,
    position: { x: number; y: number },
    source: ContextMenuSource,
  ) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { group, collapsed, hiddenThreads } = props;
  const visibleThreads = props.visibleThreads ?? [];
  const [dragOver, setDragOver] = useState(false);
  const canDrop =
    props.onDragProject &&
    props.draggedProject &&
    props.draggedProject !== group &&
    folderSection(props.draggedProject) === folderSection(group);
  if (dragOver && !canDrop) setDragOver(false);
  const rowId = sidebarFolderRowId(group.projectKey);
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const hasHiddenThreads = hiddenThreads.length > 0;
  const resolveVisitedThread = (thread: EnvironmentThreadShell) => ({
    ...thread,
    lastVisitedAt: resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    ),
  });
  const dot = hasHiddenThreads
    ? resolveSidebarFolderDot(hiddenThreads.map(resolveVisitedThread))
    : null;
  const hasCount = collapsed && hiddenThreads.length > 0;
  const allThreads = [...visibleThreads, ...hiddenThreads];
  const totalThreads = allThreads.length;
  const unreadThreads = allThreads.filter((thread) => {
    const visited = resolveVisitedThread(thread);
    return resolveSidebarFolderDot([visited]) === "unread";
  }).length;
  const repoSlug = group.repositoryIdentity?.canonicalKey
    ? formatRepositorySlug(group.repositoryIdentity.canonicalKey)
    : null;
  const uniquePaths = Array.from(
    new Map(
      group.memberProjects.map((member) => [
        `${member.environmentId}:${member.workspaceRoot}`,
        {
          path: formatWorkspacePath(member.workspaceRoot),
          environmentLabel: member.environmentLabel,
        },
      ]),
    ).values(),
  );

  const hoverCard = (
    <div className="flex min-w-56 max-w-80 flex-col gap-2 px-1 py-1.5 text-xs">
      <div className="flex items-center gap-2">
        <ProjectFavicon
          project={group}
          fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
          className="size-4 shrink-0"
        />
        <span
          className="min-w-0 flex-1 truncate font-medium text-foreground"
          dir={textDirection(group.displayName)}
        >
          {group.displayName}
        </span>
        {group.pinned ? (
          <PinIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
        ) : null}
      </div>
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <MessageCircleIcon aria-hidden className="size-3.5 shrink-0 opacity-70" />
        <span className="tabular-nums">
          {gt`${plural(
            { count: totalThreads },
            {
              one: part`${{ count: totalThreads }} chat`,
              other: part`${{ count: totalThreads }} chats`,
            },
          )}`}
          {unreadThreads > 0 ? (
            <>
              {" · "}
              {gt`${{ count: unreadThreads }} unread`}
            </>
          ) : null}
        </span>
      </div>
      {repoSlug || uniquePaths.length > 0 ? (
        <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2 text-muted-foreground">
          {repoSlug ? (
            <div className="flex items-start gap-1.5">
              <GitBranchIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 opacity-70" />
              <span className="min-w-0 truncate">{repoSlug}</span>
            </div>
          ) : null}
          {uniquePaths.map((entry) => (
            <div
              key={`${entry.environmentLabel ?? ""}:${entry.path}`}
              className="flex items-start gap-1.5"
            >
              <FolderIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 opacity-70" />
              <span className="min-w-0 break-all leading-snug">
                {entry.path}
                {entry.environmentLabel ? (
                  <span className="text-muted-foreground/70"> · {entry.environmentLabel}</span>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );

  return (
    <li
      data-testid="sidebar-project-folder"
      className="group/project-folder relative mt-2 list-none first:mt-0"
    >
      <ThreadHoverCardTrigger
        card={hoverCard}
        disabled={dragOver || Boolean(props.draggedProject)}
        render={
          <button
            type="button"
            data-sidebar-row={rowId}
            data-project-folder={group.projectKey}
            aria-expanded={!collapsed}
            draggable={!!props.onDragProject}
            onDragStart={(event) => {
              event.dataTransfer.setData(PROJECT_DRAG_TYPE, "");
              event.dataTransfer.effectAllowed = "move";
              props.onDragProject?.(group.projectKey);
            }}
            onDragEnd={() => props.onDragProject?.(null)}
            onDragOver={(event) => {
              if (!canDrop || !event.dataTransfer.types.includes(PROJECT_DRAG_TYPE)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDragOver(true);
            }}
            onDragLeave={(event) => {
              if (
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
                return;
              setDragOver(false);
            }}
            onDrop={(event) => {
              if (!canDrop || !event.dataTransfer.types.includes(PROJECT_DRAG_TYPE)) return;
              event.preventDefault();
              setDragOver(false);
              props.onDropProject(group);
            }}
            data-thread-move-over={dragOver ? "" : undefined}
            onClick={() => props.onToggle(group)}
            onContextMenu={(event) => {
              event.preventDefault();
              props.onContextMenu(
                group,
                { x: event.clientX, y: event.clientY },
                contextMenuSourceOf(event),
              );
            }}
            className="flex h-7 in-[html[data-chrome-typography=classic]]:h-7 pointer-coarse:h-8 w-full cursor-pointer [&[draggable=true]]:cursor-grab items-center gap-1.5 rounded-lg px-2 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-thread-move-over:bg-sidebar-row-hover data-thread-move-over:ring-1 data-thread-move-over:ring-inset data-thread-move-over:ring-primary/70"
          />
        }
      >
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-3 shrink-0 text-sidebar-muted-foreground/80 motion-safe:transition-transform motion-safe:duration-150",
            !collapsed && "rotate-90",
          )}
        />
        <ProjectFavicon
          project={group}
          fallbackProjects={groupIconFallbacks(group.memberProjects, group)}
          className="pointer-events-none size-3.5 shrink-0"
        />
        <span
          className="min-w-0 flex-1 truncate text-xs font-semibold text-sidebar-muted-foreground group-hover/project-folder:text-sidebar-foreground in-[html[data-chrome-typography=classic]]:text-sm"
          dir={textDirection(group.displayName)}
        >
          {group.displayName}
        </span>
        {group.pinned ? (
          <PinIcon
            aria-label={gt`Pinned`}
            role="img"
            className="size-3 shrink-0 text-sidebar-muted-foreground"
          />
        ) : null}
        {dot ? (
          <span className={cn("size-1.5 shrink-0 rounded-full", FOLDER_DOT_CLASS_NAME[dot])}>
            <span className="sr-only">{m(FOLDER_DOT_LABEL[dot])}</span>
          </span>
        ) : null}
        {/* Widens on hover/focus to reserve room for `...` and `+` buttons without covering the name. */}
        <span
          className={cn(
            "flex min-w-0 shrink-0 justify-end group-hover/project-folder:min-w-12 group-has-[[data-sidebar-action-for]:focus]/project-folder:min-w-12 pointer-coarse:min-w-14",
            !hasCount &&
              "-ml-1.5 group-hover/project-folder:ml-0 group-has-[[data-sidebar-action-for]:focus]/project-folder:ml-0 pointer-coarse:ml-0",
          )}
        >
          {hasCount ? (
            <span className="rounded-full bg-muted/70 px-1.5 py-0.5 text-2xs tabular-nums text-sidebar-muted-foreground group-hover/project-folder:invisible group-has-[[data-sidebar-action-for]:focus]/project-folder:invisible pointer-coarse:invisible">
              {hiddenThreads.length}
            </span>
          ) : null}
        </span>
      </ThreadHoverCardTrigger>
      {/* Trailing actions: `...` (project menu) to the left of `+` (new thread). */}
      <span className="absolute inset-y-0 right-1 flex items-center gap-0.5 opacity-0 focus-within:opacity-100 group-hover/project-folder:opacity-100 pointer-coarse:opacity-100">
        <SharedTooltipTrigger
          render={
            <Button
              data-sidebar-action-for={rowId}
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Project actions for ${{ project: group.displayName }}`}
              onClick={(event) => {
                event.stopPropagation();
                const rect = event.currentTarget.getBoundingClientRect();
                props.onContextMenu(
                  group,
                  { x: Math.round(rect.left), y: Math.round(rect.bottom + 4) },
                  event.detail === 0 ? "keyboard" : "mouse",
                );
              }}
            />
          }
          label={
            <T>
              Project actions for <Var>{group.displayName}</Var>
            </T>
          }
        >
          <EllipsisIcon aria-hidden />
        </SharedTooltipTrigger>
        <SharedTooltipTrigger
          render={
            <Button
              data-sidebar-action-for={rowId}
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`New thread in ${{ project: group.displayName }}`}
              onClick={(event) => {
                event.stopPropagation();
                props.onNewThread(group);
              }}
            />
          }
          label={
            <T>
              New thread in <Var>{group.displayName}</Var>
            </T>
          }
        >
          <PlusIcon aria-hidden />
        </SharedTooltipTrigger>
      </span>
    </li>
  );
});
