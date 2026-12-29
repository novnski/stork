import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { findForMessageMatch, openThreadFindOnQuery } from "./chat/threadFindStore";
import {
  filterSearchableThreads,
  leadFor,
  nextShownOrder,
  type EnvironmentThreadSearchMatch,
  type ShownOrder,
} from "@novnski/client-runtime/state/thread-search";
import { effectiveSnoozed, threadWokeAt } from "@novnski/client-runtime/state/thread-settled";
import { resolveThreadActivityTimestamp } from "@novnski/client-runtime/state/thread-sort";
import {
  foldSearchQuery,
  isMessageWordMatch,
  PALETTE_MESSAGE_LIMIT,
  pickedQuery,
  rankMessageMatches,
} from "@novnski/shared/paletteSearch";
import type { EnvironmentId, ThreadId } from "@novnski/contracts/baseSchemas";
import { useNavigate } from "@tanstack/react-router";
import { MessageCircleIcon } from "@novnski/icons";
import { createContext, Fragment, type ReactNode, use, useState } from "react";
import { T, useGT, useMessages } from "gt-react";

import { readThreadShell, usePaletteThreadShells } from "../state/entities";
import { useEnvironments } from "../state/environments";
import { useThreadSearch } from "../state/queries";
import { threadEnvironment } from "../state/threads";
import { useStableCallback } from "../hooks/useStableCallback";
import { useAtomCommand } from "../state/use-atom-command";
import { buildThreadRouteParams } from "../threadRoutes";
import { formatRelativeTimeLabel } from "@novnski/client-runtime/relative-time";
import { useUiStateStore } from "../uiStateStore";
import type { SidebarThreadSummary } from "../types";
import { buildThreadActionItems, ITEM_ICON_CLASS } from "./CommandPalette.logic";
import { useEnvironmentLookups, useProjectLookups } from "./CommandPaletteLookups";
import { ProjectFavicon } from "./ProjectFavicon";
import { resolveThreadLastVisitedAt } from "./Sidebar.logic";
import {
  RelativeTimeLabel,
  resolveSidebarThreadStatus,
  ThreadTopStatusLabel,
} from "./sidebar/SidebarThreadRow";
import { ThreadRowTrailingStatus, ThreadSearchPullRequestNumber } from "./ThreadStatusIndicators";
import { threadOpens } from "~/state/threadOpens";

/**
 * The query thread rows match a pull request number against. A context, so typing re-renders
 * only the number, not every thread row.
 */
export const CommandPaletteThreadQueryContext = createContext("");

function PaletteThreadPullRequestNumber({ thread }: { thread: SidebarThreadSummary }) {
  return (
    <ThreadSearchPullRequestNumber
      thread={thread}
      query={use(CommandPaletteThreadQueryContext)}
      settled={thread.settledOverride === "settled"}
    />
  );
}

function PaletteThreadStatus(props: {
  readonly thread: SidebarThreadSummary;
  readonly nowIso: string;
}) {
  const threadKey = scopedThreadKey(scopeThreadRef(props.thread.environmentId, props.thread.id));
  const localLastVisitedAt = useUiStateStore((state) => state.threadLastVisitedAtById[threadKey]);
  const lastVisitedAt = resolveThreadLastVisitedAt(props.thread.lastVisitedAt, localLastVisitedAt);
  const { status, topStatus } = resolveSidebarThreadStatus(
    props.thread,
    lastVisitedAt,
    threadWokeAt(props.thread, { now: props.nowIso }),
  );
  const activityTimestamp = resolveThreadActivityTimestamp(props.thread) ?? props.thread.createdAt;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground/75">
      <PaletteThreadPullRequestNumber thread={props.thread} />
      <ThreadRowTrailingStatus thread={props.thread} />
      {topStatus ? (
        <ThreadTopStatusLabel
          topStatus={topStatus}
          status={status}
          thread={props.thread}
          fallbackTime={<RelativeTimeLabel timestamp={activityTimestamp} />}
        />
      ) : (
        <RelativeTimeLabel timestamp={activityTimestamp} />
      )}
    </span>
  );
}

function isPriorityPaletteThread(
  thread: SidebarThreadSummary,
  localLastVisitedAt: string | undefined,
  nowIso: string,
): boolean {
  if (
    thread.settledOverride === "settled" ||
    thread.archivedAt !== null ||
    effectiveSnoozed(thread, { now: nowIso })
  ) {
    return false;
  }
  const lastVisitedAt = resolveThreadLastVisitedAt(thread.lastVisitedAt, localLastVisitedAt);
  const { topStatus } = resolveSidebarThreadStatus(
    thread,
    lastVisitedAt,
    threadWokeAt(thread, { now: nowIso }),
  );
  return topStatus !== null && topStatus !== "done" && topStatus !== "pending";
}

function usePriorityThreadValues(input: {
  readonly activeThread: PaletteActiveThread | null;
  readonly nowIso: string;
}): ReadonlySet<string> {
  const threads = usePaletteThreadShells();
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const values = new Set<string>();
  for (const thread of filterSearchableThreads(threads)) {
    if (
      input.activeThread !== null &&
      thread.environmentId === input.activeThread.environmentId &&
      thread.id === input.activeThread.id
    ) {
      continue;
    }
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    if (isPriorityPaletteThread(thread, threadLastVisitedAtById[key], input.nowIso)) {
      values.add(`thread:${thread.environmentId}:${thread.id}`);
    }
  }
  return values;
}

function useConnectedThreadSearch(query: string) {
  const { environments } = useEnvironments();
  const { projectEnvironmentLocationById } = useEnvironmentLookups();
  const environmentIds: ReadonlyArray<EnvironmentId> = environments
    .filter((environment) => environment.connection.phase === "connected")
    .map((environment) => environment.environmentId);
  // The palette matches environment names when there are several; older rows must match the same.
  const environmentLabels =
    environments.length > 1
      ? Object.fromEntries(
          environmentIds.flatMap((environmentId) => {
            const label = projectEnvironmentLocationById.get(environmentId)?.label;
            return label === undefined || label === null ? [] : [[environmentId, label]];
          }),
        )
      : undefined;
  return useThreadSearch(
    environmentIds,
    query,
    environmentLabels === undefined ? {} : { environmentLabels },
  );
}

type PaletteActiveThread = {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
};

/**
 * Every visible thread as a palette item. Its own hook, so the rows are cached on the
 * threads alone and keep their identity while the query changes.
 */
function useThreadActionItems(input: {
  readonly activeThread: PaletteActiveThread | null;
  readonly nowIso: string;
  readonly runThread: (thread: SidebarThreadSummary) => Promise<void>;
}) {
  const { activeThread, nowIso, runThread } = input;
  const messages = useMessages();
  const gt = useGT();
  const threads = usePaletteThreadShells();
  const { projectEnvironmentLocationById } = useEnvironmentLookups();
  const { projectByKey, projectIconFallbacksByKey } = useProjectLookups();
  const hasMultipleEnvironments = projectEnvironmentLocationById.size > 1;

  return buildThreadActionItems(
    {
      threads,
      ...(hasMultipleEnvironments
        ? {
            environmentLabelOf: (thread: (typeof threads)[number]) =>
              projectEnvironmentLocationById.get(thread.environmentId)?.label ?? null,
          }
        : {}),
      ...(activeThread ? { activeThread } : {}),
      projectByKey,
      descriptionBelow: false,
      omitTimestamp: true,
      icon: (thread) => {
        const projectKey = `${thread.environmentId}:${thread.projectId}`;
        const project = projectByKey.get(projectKey) ?? null;
        if (project) {
          return (
            <ProjectFavicon
              project={project}
              fallbackProjects={projectIconFallbacksByKey.get(projectKey) ?? []}
              className="size-4.5 shrink-0"
            />
          );
        }
        return <MessageCircleIcon className={ITEM_ICON_CLASS} />;
      },
      renderTrailingContent: (thread) => <PaletteThreadStatus thread={thread} nowIso={nowIso} />,
      renderDescription: (thread, { projectTitle }) => {
        const environmentLabel =
          projectEnvironmentLocationById.get(thread.environmentId)?.label ??
          gt({ context: "machine location" })`Remote`;
        const isCurrent =
          thread.id === activeThread?.id && thread.environmentId === activeThread.environmentId;
        const segments: Array<{ readonly key: string; readonly node: ReactNode }> = [];
        if (projectTitle) {
          segments.push({ key: "project", node: <bdi>{projectTitle}</bdi> });
        } else {
          segments.push({ key: "environment", node: <bdi>{environmentLabel}</bdi> });
        }
        if (hasMultipleEnvironments && projectTitle) {
          segments.push({ key: "environment", node: <bdi>{environmentLabel}</bdi> });
        }
        if (thread.branch) {
          segments.push({ key: "branch", node: <bdi dir="ltr">{thread.branch}</bdi> });
        }
        if (isCurrent) {
          segments.push({ key: "current", node: <T>Current</T> });
        }
        if (segments.length === 0) return null;
        return (
          <>
            {segments.map((segment, index) => (
              <Fragment key={segment.key}>
                {index > 0 ? <span aria-hidden> · </span> : null}
                {segment.node}
              </Fragment>
            ))}
          </>
        );
      },
      runThread,
    },
    messages,
  );
}

/**
 * Every visible thread as a palette item, plus, for a non-empty
 * `threadSearchQuery`, the threads whose messages match, best first.
 */
export function useCommandPaletteThreadItems(input: {
  readonly activeThread: PaletteActiveThread | null;
  readonly threadSearchQuery: string;
  readonly hasInteractedWithResults?: boolean;
}) {
  const { activeThread, threadSearchQuery, hasInteractedWithResults = false } = input;
  const messages = useMessages();
  const navigate = useNavigate();
  const messageSearch = useConnectedThreadSearch(threadSearchQuery);
  const visitThread = useAtomCommand(threadEnvironment.visit, { reportFailure: false });
  // Ranking is relative to when the palette opened, so rows do not reorder as time passes.
  const [now] = useState(() => Date.now());
  const nowIso = new Date(now).toISOString();
  // Rows already shown keep their places when a slower environment answers.
  const [shownOrder, setShownOrder] = useState<ShownOrder | null>(null);
  // Reads the query when picked, so the rows need not be rebuilt on every keystroke.
  const runThread = useStableCallback(async (thread: SidebarThreadSummary) => {
    // A pick sends its open with the query, always, so the server records
    // it; the thread view then skips its own open. The open thread is no pick.
    const isOpen =
      activeThread?.environmentId === thread.environmentId && activeThread.id === thread.id;
    if (threadSearchQuery.trim().length > 0 && !threadSearchQuery.startsWith(">") && !isOpen) {
      threadOpens.claim(thread.environmentId, thread.id, Date.now());
    }
    if (
      threadSearchQuery.trim().length > 0 &&
      !threadSearchQuery.startsWith(">") &&
      thread.lastVisitedAt !== undefined &&
      !isOpen
    ) {
      void visitThread({
        environmentId: thread.environmentId,
        input: {
          threadId: thread.id,
          // The palette's rows hold `updatedAt` through streaming ticks.
          visitedAt:
            readThreadShell(scopeThreadRef(thread.environmentId, thread.id))?.updatedAt ??
            thread.updatedAt,
          opened: true,
          searchQuery: pickedQuery(threadSearchQuery),
        },
      });
    }
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  });
  const threadItems = useThreadActionItems({
    activeThread,
    nowIso,
    runThread,
  });
  const priorityThreadValues = usePriorityThreadValues({ activeThread, nowIso });

  const itemByValue = new Map(threadItems.map((item) => [item.value, item]));
  const itemForMatch = (match: EnvironmentThreadSearchMatch) =>
    itemByValue.get(`thread:${match.environmentId}:${match.threadId}`);
  const rankedMessageItems = rankMessageMatches(
    messageSearch.matches,
    (match) => itemForMatch(match)?.threadSearch,
    foldSearchQuery(threadSearchQuery),
    now,
    { withoutTitleMatches: true },
  ).flatMap((match) => {
    const item = itemForMatch(match);
    if (!item) return [];
    // The snippet replaces the project line, so a message row is as tall as a title row.
    const { description: _description, titleTrailingContent: _trailing, ...rest } = item;
    return [
      {
        ...rest,
        descriptionBelow: true,
        // When the matching message was written, not when the thread last moved.
        ...(match.messageCreatedAt
          ? { timestamp: formatRelativeTimeLabel(match.messageCreatedAt, messages) }
          : {}),
        threadContentMatch: {
          source: match.source,
          snippet: match.snippet,
          query: messageSearch.query,
          quality: match.quality,
        },
        // Opens the thread with find on the word at the matched message, so it is in view.
        run: async () => {
          await item.run();
          openThreadFindOnQuery(
            scopedThreadKey(scopeThreadRef(match.environmentId, match.threadId)),
            findForMessageMatch(match, messageSearch.query),
          );
        },
      },
    ];
  });

  const messageItemByValue = new Map(rankedMessageItems.map((item) => [item.value, item]));
  const order = nextShownOrder(
    shownOrder,
    messageSearch.query,
    rankedMessageItems.map((item) => item.value),
    PALETTE_MESSAGE_LIMIT,
    {
      locked: hasInteractedWithResults || messageSearch.isSettled,
      canLead: (value) => {
        const item = messageItemByValue.get(value);
        return !item?.secondary && isMessageWordMatch(item?.threadContentMatch.quality);
      },
    },
  );
  if (order !== shownOrder) setShownOrder(order);
  const threadMessageItems = order.keys
    .slice(0, order.shown)
    .flatMap((value) => messageItemByValue.get(value) ?? []);

  return {
    threadItems,
    priorityThreadValues,
    threadMessageItems,
    leadingMessageValue: leadFor(order, threadSearchQuery),
    now,
    isSearchPending: messageSearch.isPending,
    isSearchFailed: messageSearch.failed,
  };
}
