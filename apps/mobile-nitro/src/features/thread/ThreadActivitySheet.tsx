import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { runAtomCommand } from "@novnski/client-runtime/state/runtime";
import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import * as Atom from "effect/reactivity/Atom";
import { toServerClock } from "@novnski/client-runtime/clock";
import type { TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatMessageTimestamp } from "@novnski/shared/messageTimestamp";
import {
  activityStepCount,
  activityStepPresentation,
  deriveThreadActivity,
  type ThreadActivityRow,
  type ThreadActivityStep,
  type ThreadActivityTurn,
} from "@novnski/client-runtime/work-log/thread-activity";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg } from "gt-i18n";
import { useEffect, useState } from "react";
import { useRoute, useNavigation, type StackNavigationProp } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";

import { openAppLink } from "../../navigation/rootNavigation.ts";
import { ViewedImages } from "./ViewedImages.tsx";
import { TimelineHtmlRender } from "./HtmlRender.tsx";
import { TimelineMcpApp } from "./McpApp.tsx";
import { UserMessageMedia } from "./MessageAttachments.tsx";
import { useTimelineEmbedWidth } from "./embedWidth.ts";
import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { threadRevealAtom } from "../../state/threadReveal.ts";
import {
  environmentThreadDetails,
  environmentThreadShells,
  threadEnvironment,
} from "../../state/threads.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";

import { useSecondClock } from "../../lib/useSecondClock.ts";
import { environmentServerConfigsAtom } from "../../state/threadList.ts";
import { CommandOutput } from "./ThreadBackgroundWorkScreen.tsx";

const noStreamingText = Atom.make<string | null>(null);

function ActivityDuration({
  threadRef,
  turn,
}: {
  threadRef: ScopedThreadRef;
  turn: ThreadActivityTurn;
}) {
  const m = useMessages();
  const theme = useTheme();
  const now = toServerClock(threadRef.environmentId, useSecondClock(turn.active));
  const duration = turn.active ? now - Date.parse(turn.startedAt) : turn.durationMs;
  const steps = activityStepCount(turn.stepCount, m);
  return (
    <Text fontSize={12} color={theme.muted}>
      {duration !== null ? `${steps} · ${formatDuration(duration, m)}` : steps}
    </Text>
  );
}

interface RowProps {
  readonly threadRef: ScopedThreadRef;
  readonly active: boolean;
  readonly streams: boolean;
}

function ActivityRow({ row, ...props }: RowProps & { row: ThreadActivityRow }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const liveText = useAtomValue(
    row.kind === "message" && row.streaming
      ? environmentThreadDetails.assistantMessageTextAtom(props.threadRef, row.id)
      : noStreamingText,
  );
  if (row.kind === "message")
    return (
      <Pressable
        onPress={() => setExpanded(!expanded)}
        layout={{
          alignSelf: row.user ? "flex-end" : "flex-start",
          paddingHorizontal: 12,
          paddingVertical: 9,
        }}
        style={{ background: row.user ? theme.userBubble : theme.groupedCard, cornerRadius: 14 }}
      >
        <Text
          fontSize={14}
          lineHeight={20}
          color={row.user ? theme.userBubbleForeground : theme.foreground}
          numberOfLines={expanded || row.streaming ? 0 : 5}
        >
          {liveText ?? row.text}
        </Text>
      </Pressable>
    );
  if (row.kind === "group")
    return (
      <View>
        <Pressable
          onPress={() => setExpanded(!expanded)}
          layout={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text fontSize={14} color={theme.muted}>
            {(expanded ? "⌄  " : "›  ") + row.label}
          </Text>
        </Pressable>
        {expanded && (
          <View layout={{ paddingLeft: 12 }}>
            {row.steps.map((step) => (
              <ActivityStep key={step.id} step={step} {...props} />
            ))}
          </View>
        )}
      </View>
    );
  return <ActivityStep step={row} {...props} />;
}

function ActivityStep({
  threadRef,
  active,
  streams,
  step,
}: RowProps & { step: ThreadActivityStep }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const { running, streamingThought, streamOutput, output, detail } = activityStepPresentation(
    step,
    active,
    expanded,
    streams,
  );
  const item = step.projectedItem.item;
  const liveText = useAtomValue(
    streamingThought
      ? environmentThreadDetails.reasoningTextAtom(threadRef, step.id)
      : noStreamingText,
  );
  return (
    <View
      layout={{ paddingHorizontal: 8, paddingBottom: running || expanded ? 8 : 0 }}
      style={{
        background: running || expanded ? theme.groupedCard : "transparent",
        cornerRadius: 12,
      }}
    >
      <Pressable
        onPress={() => setExpanded(!expanded)}
        layout={{ minHeight: 40, flexDirection: "row", gap: 8, paddingVertical: 9 }}
      >
        <Text fontSize={14} color={running ? theme.working : theme.muted}>
          {running ? "●" : expanded ? "⌄" : "›"}
        </Text>
        <Text
          layout={{ flex: 1 }}
          fontSize={14}
          lineHeight={20}
          color={step.failed ? theme.danger : running ? theme.foreground : theme.secondary}
          numberOfLines={expanded || liveText !== null ? 0 : 1}
        >
          {liveText ?? step.label}
        </Text>
      </Pressable>
      {detail ? (
        <Text fontSize={12} color={theme.muted} numberOfLines={expanded ? 0 : 2}>
          {detail}
        </Text>
      ) : null}
      {streamOutput ? (
        <CommandOutput
          environmentId={threadRef.environmentId}
          threadId={step.sourceThreadId}
          itemId={step.itemId}
        />
      ) : null}
      {output ? (
        <Text fontSize={12} color={theme.secondary} numberOfLines={expanded ? 0 : 4}>
          {output}
        </Text>
      ) : null}
      {item.type === "todo_list" &&
        item.steps.map((task) => (
          <Text
            key={task.id}
            fontSize={14}
            color={task.status === "running" ? theme.foreground : theme.secondary}
            numberOfLines={0}
          >
            {(task.status === "completed" ? "✓  " : task.status === "running" ? "◉  " : "○  ") +
              task.text}
          </Text>
        ))}
    </View>
  );
}

/** Names a library image and leads back to the message it belongs to. */
function LibraryCaption(props: {
  readonly name: string;
  readonly time: string;
  readonly onShowInChat: () => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  return (
    <Pressable
      onPress={props.onShowInChat}
      layout={{ minHeight: 44, justifyContent: "center", gap: 2, paddingVertical: 4 }}
    >
      <Text fontSize={12} color={theme.muted} numberOfLines={1}>
        {`${props.name} · ${props.time}`}
      </Text>
      <Text fontSize={12} fontWeight="semibold" color={theme.secondary}>
        {m(msg("Show in chat"))}
      </Text>
    </Pressable>
  );
}

function LibraryHistory(props: {
  readonly threadRef: ScopedThreadRef;
  readonly imageCount: number;
  readonly loading: boolean;
  readonly failed: boolean;
}) {
  const { imageCount, loading, threadRef } = props;
  const { environmentId, threadId } = threadRef;
  const theme = useTheme();
  const m = useMessages();
  const [search, setSearch] = useState({ imageCount, loading, pages: 0 });
  const currentSearch = nextLibrarySearch(search, { imageCount, loading });
  if (currentSearch !== search) setSearch(currentSearch);
  // The first images load by themselves; after that the reader asks for more.
  const waits = props.failed || imageCount > 0 || librarySearchAsks(currentSearch);
  useEffect(() => {
    if (loading || waits) return;
    void runAtomCommand(
      appAtomRegistry,
      threadEnvironment.loadEarlierHistory,
      { environmentId, input: { threadId } },
      { reportFailure: false },
    );
  }, [environmentId, loading, threadId, waits]);
  if (!waits || loading) {
    return (
      <Text fontSize={12} color={theme.muted} textAlign="center" layout={{ paddingVertical: 8 }}>
        {m(msg("Looking for earlier images…"))}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={() => {
        setSearch({ imageCount, loading, pages: 0 });
        void runAtomCommand(appAtomRegistry, threadEnvironment.loadEarlierHistory, {
          environmentId,
          input: { threadId },
        });
      }}
      layout={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Text fontSize={13} fontWeight="semibold" color={theme.secondary}>
        {m(msg("Look further back"))}
      </Text>
    </Pressable>
  );
}

export function ThreadActivitySheet() {
  const theme = useTheme();
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const m = useMessages();
  const params = useRoute().params as DetailRoutes["ThreadActivity"];
  const threadRef = scopeThreadRef(params.environmentId, params.threadId);
  const [tab, setTab] = useState<"activity" | "library" | "details">(params.initialTab);
  const [expandedTurns, setExpandedTurns] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const streams = useAtomValue(
    environmentServerConfigsAtom,
    (configs) =>
      configs.get(threadRef.environmentId)?.environment.capabilities.commandOutputStreaming ===
      true,
  );
  const items = useAtomValue(
    environmentThreadDetails.isolatedTimelineVisibleTurnItemsAtom(threadRef),
  );
  const shell = useAtomValue(environmentThreadShells.quietThreadShellAtom(threadRef));
  const activeRunId = shell?.source.activeRunId ?? null;
  const isWorking =
    activeRunId !== null ||
    shell?.source.status === "running" ||
    shell?.source.status === "starting";

  const activity = deriveThreadActivity(items, {
    activeRunId,
    isWorking,
    workspaceRoot: params.workspaceRoot ?? undefined,
    resolve: m,
  });

  const history = useAtomValue(environmentThreadDetails.historyAtom(threadRef));
  const showInChat = (itemId: TurnItemId) => {
    appAtomRegistry.set(threadRevealAtom(scopedThreadKey(threadRef)), itemId);
    navigation.goBack();
  };

  const width = useTimelineEmbedWidth();
  const [openVisual, setOpenVisual] = useState<string | null>(null);

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.sheet }}>
      <View
        layout={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 4,
        }}
      >
        <Pressable
          onPress={() => setTab("details")}
          layout={{ paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 }}
          style={{
            background: tab === "details" ? theme.subtle : "transparent",
            cornerRadius: 999,
            borderColor: theme.border,
          }}
        >
          <Text
            fontSize={13}
            fontWeight="semibold"
            color={tab === "details" ? theme.foreground : theme.muted}
          >
            {m(msg("Details"))}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("activity")}
          layout={{ paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 }}
          style={{
            background: tab === "activity" ? theme.subtle : "transparent",
            cornerRadius: 999,
            borderColor: theme.border,
          }}
        >
          <Text
            fontSize={13}
            fontWeight="semibold"
            color={tab === "activity" ? theme.foreground : theme.muted}
          >
            {m(msg("Activity"))}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("library")}
          layout={{ paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 }}
          style={{
            background: tab === "library" ? theme.subtle : "transparent",
            cornerRadius: 999,
            borderColor: theme.border,
          }}
        >
          <Text
            fontSize={13}
            fontWeight="semibold"
            color={tab === "library" ? theme.foreground : theme.muted}
          >
            {m(msg("Library"))}
          </Text>
        </Pressable>
      </View>

      <ScrollPage
        key={tab}
        anchorsToEnd={tab === "activity"}
        gap={12}
        paddingTop={12}
        paddingBottom={28}
        paddingHorizontal={16}
        background={theme.sheet}
      >
        {tab === "details" ? (
          <View layout={{ gap: 8 }}>
            {params.workspaceRoot ? (
              <Text fontSize={13} numberOfLines={2} color={theme.muted}>
                {params.workspaceRoot}
              </Text>
            ) : null}
            <View
              layout={{ borderWidth: 1, overflow: "hidden" }}
              style={{ cornerRadius: 14, borderColor: theme.border, background: theme.groupedCard }}
            >
              {[
                { title: m(msg("Files")), open: () => navigation.push("ThreadFiles", threadRef) },
                {
                  title: m(msg("Changes")),
                  open: () => navigation.push("ThreadReview", threadRef),
                },
                { title: m(msg("Git")), open: () => navigation.push("GitOverview", threadRef) },
                { title: m(msg("Agents")), open: () => navigation.push("ThreadAgents", threadRef) },
                {
                  title: m(msg("Automations")),
                  open: () => openAppLink({ kind: "settings", screen: { name: "ScheduledTasks" } }),
                },
              ].map((item) => (
                <Pressable key={item.title} onPress={item.open} layout={{ padding: 14 }}>
                  <Text fontSize={15} color={theme.foreground}>
                    {item.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : tab === "activity" ? (
          isWorking && !activity.turns.length ? (
            <Text fontSize={14} color={theme.muted}>
              {m(msg("Working…"))}
            </Text>
          ) : activity.turns.length === 0 ? (
            <View
              layout={{ padding: 16, borderWidth: 1 }}
              style={{
                background: theme.subtle,
                cornerRadius: 14,
                borderColor: theme.border,
              }}
            >
              <Text fontSize={14} color={theme.muted} textAlign="center" numberOfLines={0}>
                {m(
                  msg("Tool calls, file reads, commands, and reasoning will appear here by turn."),
                )}
              </Text>
            </View>
          ) : (
            activity.turns.map((turn) => {
              const expanded =
                expandedTurns.get(turn.key) ?? (turn.active || turn === activity.turns.at(-1));
              return (
                <View
                  key={turn.key}
                  layout={{
                    paddingHorizontal: expanded ? 0 : 14,
                    gap: 4,
                    borderWidth: expanded ? 0 : 1,
                  }}
                  style={{
                    background: expanded ? "transparent" : theme.subtle,
                    cornerRadius: 14,
                    borderColor: theme.border,
                  }}
                >
                  <Pressable
                    onPress={() =>
                      setExpandedTurns((current) => new Map(current).set(turn.key, !expanded))
                    }
                    layout={{ gap: 4, paddingVertical: 8, minHeight: 44, justifyContent: "center" }}
                  >
                    <View
                      layout={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
                        {expanded ? "⌄  " : "›  "}
                        {formatMessageTimestamp(turn.startedAt)}
                        {turn.active ? ` · ${m(msg("Live"))}` : ""}
                      </Text>
                      <ActivityDuration threadRef={threadRef} turn={turn} />
                    </View>
                    {turn.promptPreview ? (
                      <Text fontSize={12} color={theme.muted} numberOfLines={1}>
                        {turn.promptPreview}
                      </Text>
                    ) : null}
                  </Pressable>
                  {expanded && (
                    <View layout={{ gap: 6, paddingTop: 4 }}>
                      {turn.rows.map((row) => (
                        <ActivityRow
                          key={row.id}
                          active={turn.active}
                          streams={streams}
                          threadRef={threadRef}
                          row={row}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )
        ) : (
          <View layout={{ gap: 12 }}>
            <View
              layout={{ padding: 14, gap: 8, borderWidth: 1 }}
              style={{
                background: theme.subtle,
                cornerRadius: 14,
                borderColor: theme.border,
              }}
            >
              <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
                {m(msg("Viewed by agent"))}
              </Text>
              {activity.viewedImages.length > 0 ? (
                <ViewedImages
                  threadRef={threadRef}
                  images={activity.viewedImages}
                  renderCaption={(image) => (
                    <LibraryCaption
                      name={image.label}
                      time={formatMessageTimestamp(image.createdAt)}
                      onShowInChat={() => showInChat(image.itemId)}
                    />
                  )}
                />
              ) : history.hasMoreHistory ? null : (
                <Text fontSize={12} color={theme.muted} numberOfLines={0}>
                  {m(msg("Images the agent reads or captures appear here."))}
                </Text>
              )}
              {history.hasMoreHistory ? (
                <LibraryHistory
                  threadRef={threadRef}
                  imageCount={activity.viewedImages.length + activity.uploads.length}
                  loading={history.loading}
                  failed={history.error !== null}
                />
              ) : null}
            </View>
            {activity.uploads.length > 0 && (
              <View layout={{ gap: 8 }}>
                <Text fontWeight="semibold" fontSize={14} color={theme.foreground}>
                  {m(msg("Attachments"))}
                </Text>
                {activity.uploads.map((image) => (
                  <View key={image.id}>
                    <UserMessageMedia
                      threadRef={threadRef}
                      attachments={[image]}
                      maxWidth={width}
                      align="flex-start"
                    />
                    <LibraryCaption
                      name={image.name}
                      time={formatMessageTimestamp(image.createdAt)}
                      onShowInChat={() => showInChat(image.itemId)}
                    />
                  </View>
                ))}
              </View>
            )}
            {activity.sharedVisuals.length > 0 ? (
              <View
                layout={{ padding: 14, gap: 8, borderWidth: 1 }}
                style={{
                  background: theme.subtle,
                  cornerRadius: 14,
                  borderColor: theme.border,
                }}
              >
                <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
                  {m(msg("Shared visuals"))}
                </Text>
                {activity.sharedVisuals.map((visual) => (
                  <View key={visual.id} layout={{ gap: 8 }}>
                    <Pressable
                      onPress={() =>
                        setOpenVisual((current) => (current === visual.id ? null : visual.id))
                      }
                      layout={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}
                    >
                      <Text
                        fontSize={14}
                        layout={{ flex: 1 }}
                        color={theme.foreground}
                        numberOfLines={2}
                      >
                        {visual.title}
                      </Text>
                      <Text fontSize={12} color={theme.secondary}>
                        {formatMessageTimestamp(visual.createdAt)}
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
            {activity.sharedVisuals.map((visual) =>
              openVisual !== visual.id ? null : visual.kind === "html-render" ? (
                <TimelineHtmlRender
                  key={visual.id}
                  environmentId={threadRef.environmentId}
                  threadId={threadRef.threadId}
                  render={visual.render}
                />
              ) : (
                <TimelineMcpApp
                  key={visual.id}
                  environmentId={threadRef.environmentId}
                  threadId={visual.sourceThreadId}
                  conversationThreadId={threadRef.threadId}
                  itemId={visual.itemId}
                  revision={visual.revision}
                  app={visual.app}
                />
              ),
            )}
          </View>
        )}
      </ScrollPage>
    </View>
  );
}
