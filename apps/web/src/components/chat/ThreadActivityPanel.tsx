import { useAtomValue } from "@effect/atom-react";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import type { RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { ActivityIcon } from "@novnski/icons";
import { T, useGT, useMessages } from "gt-react";
import { use, useState } from "react";

import {
  ActivityDetailsContext,
  ActivityWorkContext,
  useChatActivityHighlightStore,
} from "~/chatActivityHighlightStore";
import { cn } from "~/lib/utils";
import { useQuietThreadShell, useThreadHistory } from "~/state/entities";
import { environmentThreadDetails, threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { textDirection } from "~/textDirection";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
import { ActivityFeed, type ActivityFeedContext } from "./ActivityFeed";
import { ConversationStatus } from "./ConversationStatus";
import { PanelEmptyState } from "./PanelEmptyState";
import { EnvironmentSubagentAvatar } from "./V2LifecycleRow";
import { ThreadLibrary } from "./ThreadLibrary";
import { ThreadNow } from "./ThreadNow";

export function ThreadActivityPanel(
  props: ActivityFeedContext & {
    readonly embedded?:
      | {
          readonly initialTab?: "activity" | "library" | undefined;
          readonly focusedRunId?: RunId | null | undefined;
          readonly focusSequence?: number | undefined;
        }
      | undefined;
  },
) {
  const { threadRef, workspaceRoot, onImageExpand, embedded } = props;
  const gt = useGT();
  const m = useMessages();
  const visibleTurnItems = useAtomValue(
    environmentThreadDetails.isolatedTimelineVisibleTurnItemsAtom(threadRef),
  );
  const threadHistory = useThreadHistory(threadRef);
  const loadEarlierHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    label: "load earlier thread history",
    reportFailure: false,
  });
  const shell = useQuietThreadShell(threadRef);
  const parentDetails = use(ActivityDetailsContext);
  const details = embedded ? null : parentDetails;
  const parentWork = use(ActivityWorkContext);
  const work = embedded ? null : parentWork;
  const storeFocusSequence = useChatActivityHighlightStore((state) => state.focusSequence);
  const storeFocusedRunId = useChatActivityHighlightStore((state) => state.focusedRunId);
  const storeActiveTab = useChatActivityHighlightStore((state) =>
    state.activeTab === "details" && !details ? "activity" : state.activeTab,
  );
  const setStoreActiveTab = useChatActivityHighlightStore((state) => state.setActiveTab);
  const [embeddedTabState, setEmbeddedTabState] = useState<{
    readonly tab: "activity" | "library";
    readonly sequence: number;
  }>(() => ({
    tab: embedded?.initialTab ?? "activity",
    sequence: embedded?.focusSequence ?? 0,
  }));
  const embeddedSequence = embedded?.focusSequence ?? 0;
  if (embedded && embeddedTabState.sequence !== embeddedSequence) {
    setEmbeddedTabState({
      tab: embedded.initialTab ?? "activity",
      sequence: embeddedSequence,
    });
  }
  const focusSequence = embedded ? embeddedSequence : storeFocusSequence;
  const focusedRunId = embedded ? (embedded.focusedRunId ?? null) : storeFocusedRunId;
  const activeTab = embedded ? embeddedTabState.tab : storeActiveTab;
  const setActiveTab = (tab: "activity" | "library" | "details") => {
    if (embedded) {
      if (tab === "activity" || tab === "library") {
        setEmbeddedTabState((current) => ({ ...current, tab }));
      }
      return;
    }
    setStoreActiveTab(tab);
  };
  const sections = [
    ...(details ? [{ id: "details" as const, label: <T>Details</T> }] : []),
    { id: "activity", label: <T>Activity</T> },
    { id: "library", label: <T>Library</T> },
  ] as const;

  const activeRunId = shell?.source.activeRunId ?? null;
  const isWorking =
    activeRunId !== null ||
    shell?.source.status === "running" ||
    shell?.source.status === "starting";

  const activity = deriveThreadActivity(visibleTurnItems, {
    activeRunId,
    isWorking,
    workspaceRoot,
    resolve: m,
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex shrink-0 justify-center px-4 pt-1.5 pb-3">
        <div
          role="tablist"
          aria-label={gt`Activity sections`}
          className="flex w-full max-w-sm flex-wrap items-center justify-center gap-0.5 rounded-xl bg-muted/60 p-1"
        >
          {sections.map(({ id, label }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              tabIndex={activeTab === id ? 0 : -1}
              onClick={() => setActiveTab(id)}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey) return;
                const count = sections.length;
                let target;
                switch (event.key) {
                  case "ArrowLeft":
                    target = (index + count - 1) % count;
                    break;
                  case "ArrowRight":
                    target = (index + 1) % count;
                    break;
                  case "Home":
                    target = 0;
                    break;
                  case "End":
                    target = count - 1;
                    break;
                  default:
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                const next = sections[target];
                if (next) setActiveTab(next.id);
                event.currentTarget.parentElement?.querySelectorAll("button")[target]?.focus();
              }}
              className={cn(
                "inline-flex min-h-7 flex-auto cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-chrome transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-9",
                activeTab === id
                  ? "bg-background font-medium text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ScrollArea
        key={activeTab}
        scrollFade={activeTab !== "activity"}
        observeContent
        className="min-h-0 flex-1"
      >
        <div
          className={cn(
            "flex flex-col px-4 pt-1 pb-6",
            activeTab === "activity" ? "gap-2" : "gap-3",
          )}
        >
          {activeTab === "details" ? (
            <>
              {shell ? <ContactCard threadRef={threadRef} shell={shell} /> : null}
              {details}
            </>
          ) : activeTab === "activity" ? (
            !isWorking && activity.turns.length === 0 && !threadHistory.hasMoreHistory ? (
              <PanelEmptyState icon={ActivityIcon} title={<T>No activity yet</T>}>
                <T>Everything the agent does for you shows up here, step by step.</T>
              </PanelEmptyState>
            ) : (
              <>
                {threadHistory.hasMoreHistory ? (
                  <div className="flex justify-center pb-1">
                    <Button
                      variant="ghost-muted"
                      size="xs"
                      disabled={threadHistory.loading}
                      onClick={() =>
                        void loadEarlierHistory({
                          environmentId: threadRef.environmentId,
                          input: { threadId: threadRef.threadId },
                        })
                      }
                    >
                      {threadHistory.loading ? gt`Loading earlier turns…` : gt`Load earlier turns`}
                    </Button>
                  </div>
                ) : null}
                <ActivityFeed
                  key={`${threadRef.environmentId}:${threadRef.threadId}:${focusSequence}`}
                  focusedRunId={focusedRunId}
                  turns={activity.turns}
                  working={isWorking}
                  onOpenRelatedThread={props.onOpenRelatedThread}
                  onRevealItem={props.onRevealItem}
                  threadRef={threadRef}
                  workspaceRoot={workspaceRoot}
                  onImageExpand={onImageExpand}
                />
              </>
            )
          ) : (
            <ThreadLibrary
              activity={activity}
              threadRef={threadRef}
              workspaceRoot={workspaceRoot}
              onImageExpand={onImageExpand}
              onRevealItem={props.onRevealItem}
            />
          )}
        </div>
      </ScrollArea>
      {activeTab === "activity" && work ? (
        <div className="shrink-0 border-t border-border/60 px-4 pt-2.5 pb-1">
          <ThreadNow attention={null} work={work} goal={null} />
        </div>
      ) : null}
    </div>
  );
}

/** Who this chat is with, as a messaging app opens a contact. */
function ContactCard(props: {
  readonly threadRef: ScopedThreadRef;
  readonly shell: NonNullable<ReturnType<typeof useQuietThreadShell>>;
}) {
  const { threadRef, shell } = props;
  return (
    <div className="flex flex-col items-center px-2 pt-2 pb-3 text-center">
      <EnvironmentSubagentAvatar
        environmentId={threadRef.environmentId}
        providerInstanceId={shell.providerInstanceId}
        size="lg"
      />
      <h3
        dir={textDirection(shell.title)}
        className="mt-2.5 line-clamp-3 max-w-full text-base/5.5 font-semibold wrap-anywhere text-balance text-foreground"
      >
        {shell.title}
      </h3>
      <ConversationStatus threadRef={threadRef} className="mt-0.5 max-w-full text-chrome" />
    </div>
  );
}
