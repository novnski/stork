import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@novnski/client-runtime/clock";
import {
  activityStepCount,
  activityStepPresentation,
  deriveThreadActivity,
  type ThreadActivityRow,
  type ThreadActivityStep,
} from "@novnski/client-runtime/work-log/thread-activity";
import type { RunId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg, T, useGT, useMessages } from "gt-react-native";
import { useNavigation } from "@react-navigation/native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import { ThreadMarkdownImage, MarkdownImageAvailableWidthContext } from "./ThreadMarkdownImage";
import { FilePreviewModal, type FilePreviewSource } from "../../components/ui/FilePreviewModal";
import { ThreadHtmlRender } from "./HtmlRenderWebView";
import { ThreadMcpApp } from "./McpAppWebView";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { openSettings } from "../settings/settings-navigation";
import { Sheet } from "../../components/ui/Sheet";
import { useTimelineVisibleTurnItems } from "../../state/use-thread-detail";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useMessageTimeFormatter } from "./useMessageTimeFormatter";
import { useVisibleSecondClock } from "./use-visible-second-clock";
import { ThreadCommandOutput, useCommandOutputStreaming } from "./thread-command-output";

function LiveDuration({ threadRef, startedAt }: { threadRef: ScopedThreadRef; startedAt: string }) {
  const now = toServerClock(threadRef.environmentId, useVisibleSecondClock(true));
  return formatDuration(now - Date.parse(startedAt), useMessages());
}

function StreamedText({
  threadRef,
  id,
  reasoning,
}: {
  threadRef: ScopedThreadRef;
  id: string;
  reasoning?: boolean;
}) {
  return useAtomValue(
    reasoning
      ? environmentThreadDetails.reasoningTextAtom(threadRef, id)
      : environmentThreadDetails.assistantMessageTextAtom(threadRef, id),
  );
}

interface RowProps {
  readonly threadRef: ScopedThreadRef;
  readonly active: boolean;
  readonly streams: boolean;
}

function ActivityRow({ row, ...props }: RowProps & { row: ThreadActivityRow }) {
  const [expanded, setExpanded] = useState(false);
  if (row.kind === "message") {
    return (
      <Pressable
        onPress={() => setExpanded(!expanded)}
        className={
          row.user
            ? "my-1 max-w-[95%] self-end rounded-2xl rounded-br-sm bg-user-bubble px-3 py-2"
            : "my-1 max-w-[95%] self-start rounded-2xl rounded-bl-sm bg-grouped-card px-3 py-2"
        }
      >
        <Text
          numberOfLines={expanded || row.streaming ? 0 : 5}
          className={row.user ? "text-sm text-user-bubble-foreground" : "text-sm text-foreground"}
        >
          {row.streaming ? <StreamedText threadRef={props.threadRef} id={row.id} /> : row.text}
        </Text>
      </Pressable>
    );
  }
  if (row.kind === "group")
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          className="min-h-10 justify-center px-2"
        >
          <Text className="text-sm text-foreground-muted">
            {expanded ? "⌄  " : "›  "}
            {row.label}
          </Text>
        </Pressable>
        {expanded && (
          <View className="ml-3 border-l border-border-subtle pl-1">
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
  step,
  streams,
}: RowProps & { step: ThreadActivityStep }) {
  const [expanded, setExpanded] = useState(false);
  const { themeAppearance } = useAppearancePreferences();
  const { running, streamingThought, streamOutput, output, detail } = activityStepPresentation(
    step,
    active,
    expanded,
    streams,
  );
  const item = step.projectedItem.item;
  return (
    <View className={running || expanded ? "my-1 rounded-xl bg-grouped-card px-2 pb-2" : "px-2"}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        className="min-h-10 flex-row items-start gap-2 py-2"
      >
        <Text className={running ? "text-info" : "text-foreground-muted"}>
          {running ? "●" : expanded ? "⌄" : "›"}
        </Text>
        <Text
          className={`min-w-0 flex-1 text-sm ${step.failed ? "text-danger-foreground" : running ? "font-acvila-medium text-foreground" : "text-foreground-secondary"}`}
          numberOfLines={expanded || streamingThought ? 0 : 1}
        >
          {streamingThought ? (
            <StreamedText threadRef={threadRef} id={step.id} reasoning />
          ) : (
            step.label
          )}
        </Text>
      </Pressable>
      {detail ? (
        <Text className="font-mono text-xs text-foreground-muted" numberOfLines={expanded ? 0 : 2}>
          {detail}
        </Text>
      ) : null}
      {streamOutput ? (
        <ThreadCommandOutput
          environmentId={threadRef.environmentId}
          threadId={step.sourceThreadId}
          itemId={step.itemId}
          themeAppearance={themeAppearance}
        />
      ) : null}
      {output ? (
        <Text
          className="font-mono text-xs text-foreground-secondary"
          numberOfLines={expanded ? 0 : 4}
        >
          {output}
        </Text>
      ) : null}
      {item.type === "todo_list" &&
        item.steps.map((task) => (
          <Text key={task.id} className="pb-1 text-sm text-foreground-secondary">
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
  const gt = useGT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={gt`Show in chat`}
      onPress={props.onShowInChat}
      className="min-h-11 flex-row items-center justify-between gap-2 rounded-lg px-1 active:bg-subtle"
    >
      <Text className="min-w-0 flex-1 text-xs text-foreground-muted" numberOfLines={1}>
        {props.name} · {props.time}
      </Text>
      <Text className="font-acvila-medium text-xs text-foreground-secondary">
        <T>Show in chat</T>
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
  const loadEarlierHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    reportFailure: false,
  });
  const [search, setSearch] = useState({ imageCount, loading, pages: 0 });
  const currentSearch = nextLibrarySearch(search, { imageCount, loading });
  if (currentSearch !== search) setSearch(currentSearch);
  // The first images load by themselves; after that the reader asks for more.
  const waits = props.failed || imageCount > 0 || librarySearchAsks(currentSearch);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- pages earlier history from the server until the library has something to show
  useEffect(() => {
    if (loading || waits) return;
    void loadEarlierHistory({ environmentId, input: { threadId } });
  }, [environmentId, loadEarlierHistory, loading, threadId, waits]);
  return waits && !loading ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setSearch({ imageCount, loading, pages: 0 });
        void loadEarlierHistory({ environmentId, input: { threadId } });
      }}
      className="min-h-11 items-center justify-center rounded-lg active:bg-subtle"
    >
      <Text className="font-acvila-medium text-xs text-foreground-secondary">
        <T>Look further back</T>
      </Text>
    </Pressable>
  ) : (
    <Text className="py-2 text-center text-xs text-foreground-muted">
      <T>Looking for earlier images…</T>
    </Text>
  );
}

export function ThreadActivitySheet(props: {
  readonly initialTab: "details" | "activity";
  readonly detailRef: ScopedThreadRef;
  readonly activeRunId: RunId | null;
  readonly isWorking: boolean;
  readonly workspaceRoot?: string | null;
  readonly onShowInChat: (itemId: TurnItemId) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const m = useMessages();
  const formatTime = useMessageTimeFormatter();
  const insets = useSafeAreaInsets();
  const [preview, setPreview] = useState<FilePreviewSource | null>(null);
  const [width, setWidth] = useState(0);
  const [opened, setOpened] = useState<string | null>(null);
  const { environmentId, threadId } = props.detailRef;
  const iconColor = useAppearancePreferences().themeVariables["--color-icon-subtle"];
  const [tab, setTab] = useState<"activity" | "library" | "details">(props.initialTab);
  const streams = useCommandOutputStreaming(environmentId);
  const [expandedTurns, setExpandedTurns] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const follow = () => {
    if (tab === "activity" && following.current) scroll.current?.scrollToEnd({ animated: false });
  };
  const visibleTurnItems = useTimelineVisibleTurnItems(props.detailRef);
  const history = useAtomValue(environmentThreadDetails.historyAtom(props.detailRef));
  const activity = deriveThreadActivity(visibleTurnItems, {
    activeRunId: props.activeRunId,
    isWorking: props.isWorking,
    workspaceRoot: props.workspaceRoot ?? undefined,
    resolve: m,
  });

  return (
    <Sheet title={gt`Overview`} onClose={props.onClose}>
      <View className="flex-row flex-wrap gap-2 px-5 pb-3 pt-1">
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "details" }}
          onPress={() => setTab("details")}
          className={`rounded-full px-3 py-1.5 ${tab === "details" ? "bg-grouped-card" : "bg-transparent"}`}
        >
          <Text
            className={`font-acvila-medium text-xs ${tab === "details" ? "text-foreground" : "text-foreground-muted"}`}
          >
            <T>Details</T>
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "activity" }}
          onPress={() => {
            following.current = true;
            setAway(false);
            setTab("activity");
            scroll.current?.scrollToEnd({ animated: false });
          }}
          className={`rounded-full px-3 py-1.5 ${
            tab === "activity" ? "bg-grouped-card" : "bg-transparent"
          }`}
        >
          <Text
            className={`font-acvila-medium text-xs ${
              tab === "activity" ? "text-foreground" : "text-foreground-muted"
            }`}
          >
            <T>Activity</T>
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === "library" }}
          onPress={() => setTab("library")}
          className={`rounded-full px-3 py-1.5 ${
            tab === "library" ? "bg-grouped-card" : "bg-transparent"
          }`}
        >
          <Text
            className={`font-acvila-medium text-xs ${
              tab === "library" ? "text-foreground" : "text-foreground-muted"
            }`}
          >
            <T>Library</T>
          </Text>
        </Pressable>
      </View>

      <ScrollView
        key={tab}
        ref={scroll}
        onLayout={follow}
        onContentSizeChange={follow}
        onScroll={
          tab === "activity"
            ? ({ nativeEvent }) => {
                const { contentSize, contentOffset, layoutMeasurement } = nativeEvent;
                const atEnd = contentSize.height - contentOffset.y - layoutMeasurement.height <= 24;
                following.current = atEnd;
                setAway(!atEnd);
              }
            : undefined
        }
        scrollEventThrottle={32}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: Math.max(24, insets.bottom),
        }}
      >
        {tab === "details" ? (
          <View className="gap-2">
            {props.workspaceRoot ? (
              <Text className="text-sm text-foreground-muted" numberOfLines={2}>
                {props.workspaceRoot}
              </Text>
            ) : null}
            <View className="overflow-hidden rounded-2xl border border-border-subtle bg-grouped-card">
              {[
                {
                  title: gt`Files`,
                  open: () => navigation.navigate("ThreadFiles", { environmentId, threadId }),
                },
                {
                  title: gt`Changes`,
                  open: () => navigation.navigate("ThreadReview", { environmentId, threadId }),
                },
                {
                  title: gt`Git`,
                  open: () => navigation.navigate("GitOverview", { environmentId, threadId }),
                },
                {
                  title: gt`Agents`,
                  open: () => navigation.navigate("ThreadAgents", { environmentId, threadId }),
                },
                {
                  title: gt`Automations`,
                  open: () => openSettings(navigation, "SettingsScheduledTasks"),
                },
              ].map((item) => (
                <Pressable
                  key={item.title}
                  accessibilityRole="button"
                  onPress={() => {
                    props.onClose();
                    item.open();
                  }}
                  className="px-4 py-3.5 active:bg-subtle"
                >
                  <Text className="text-sm font-acvila-medium text-foreground">{item.title}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : tab === "activity" ? (
          props.isWorking && !activity.turns.length ? (
            <Text className="text-sm text-foreground-muted">{m(msg("Working…"))}</Text>
          ) : activity.turns.length === 0 ? (
            <View className="rounded-2xl border border-border-subtle bg-grouped-card px-4 py-6">
              <Text className="text-center font-sans text-sm text-foreground-muted">
                <T>Tool calls, file reads, commands, and reasoning will appear here by turn.</T>
              </Text>
            </View>
          ) : (
            activity.turns.map((turn) => {
              const expanded =
                expandedTurns.get(turn.key) ?? (turn.active || turn === activity.turns.at(-1));
              const duration = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;
              return (
                <View
                  key={turn.key}
                  className={
                    expanded
                      ? "gap-2 py-2"
                      : "rounded-2xl border border-border-subtle bg-grouped-card px-3.5"
                  }
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() =>
                      setExpandedTurns((current) => new Map(current).set(turn.key, !expanded))
                    }
                    className={expanded ? "gap-2" : "min-h-11 justify-center gap-1 py-2"}
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="font-acvila-semibold text-xs text-foreground">
                        {expanded ? "⌄  " : "›  "}
                        {formatTime(turn.startedAt)}
                        {turn.active ? ` · ${gt`Live`}` : null}
                      </Text>
                      <Text className="font-sans text-xs text-foreground-muted">
                        {activityStepCount(turn.stepCount, m)}
                        {turn.active ? (
                          <>
                            {" · "}
                            <LiveDuration threadRef={props.detailRef} startedAt={turn.startedAt} />
                          </>
                        ) : duration ? (
                          ` · ${duration}`
                        ) : (
                          ""
                        )}
                      </Text>
                    </View>
                    {turn.promptPreview ? (
                      <Text numberOfLines={1} className="font-sans text-xs text-foreground-muted">
                        {turn.promptPreview}
                      </Text>
                    ) : null}
                  </Pressable>
                  {expanded && (
                    <View className="border-t border-border-subtle pt-1">
                      {turn.rows.map((row) => (
                        <ActivityRow
                          key={row.id}
                          row={row}
                          active={turn.active}
                          threadRef={props.detailRef}
                          streams={streams}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )
        ) : (
          <View
            className="gap-3"
            onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
          >
            <View className="gap-2 rounded-2xl border border-border-subtle bg-grouped-card p-3.5">
              <Text className="font-acvila-semibold text-xs text-foreground">
                <T>Viewed by agent</T>
              </Text>
              {activity.viewedImages.length === 0 ? (
                history.hasMoreHistory ? null : (
                  <Text className="font-sans text-xs text-foreground-muted">
                    <T>Images the agent reads or captures appear here.</T>
                  </Text>
                )
              ) : (
                <MarkdownImageAvailableWidthContext value={Math.max(1, width - 30)}>
                  {width > 0 &&
                    activity.viewedImages.map((image) => {
                      const asset = resolveViewedImageAsset(image.path, {
                        threadId,
                        workspaceRoot: props.workspaceRoot,
                      });
                      return (
                        asset && (
                          <View key={image.id} className="gap-1">
                            <ThreadMarkdownImage
                              environmentId={environmentId}
                              resource={asset.resource}
                              alt={asset.alt}
                              srcFragment={asset.srcFragment}
                              storedSize={image.dimensions}
                              onPressPreview={setPreview}
                            />
                            <LibraryCaption
                              name={image.label}
                              time={formatTime(image.createdAt)}
                              onShowInChat={() => props.onShowInChat(image.itemId)}
                            />
                          </View>
                        )
                      );
                    })}
                </MarkdownImageAvailableWidthContext>
              )}
              {history.hasMoreHistory ? (
                <LibraryHistory
                  threadRef={props.detailRef}
                  imageCount={activity.viewedImages.length + activity.uploads.length}
                  loading={history.loading}
                  failed={history.error !== null}
                />
              ) : null}
            </View>
            {activity.uploads.length > 0 && width > 0 && (
              <View className="gap-2">
                <Text className="font-acvila-semibold text-sm text-foreground">
                  <T>Attachments</T>
                </Text>
                <MarkdownImageAvailableWidthContext value={width}>
                  {activity.uploads.map((image) => (
                    <View key={image.id} className="gap-1">
                      <ThreadMarkdownImage
                        environmentId={environmentId}
                        resource={{
                          _tag: "attachment",
                          attachmentId: image.id,
                          fileName: image.name,
                          mimeType: image.mimeType,
                          disposition: "inline",
                        }}
                        alt={image.name}
                        onPressPreview={setPreview}
                      />
                      <LibraryCaption
                        name={image.name}
                        time={formatTime(image.createdAt)}
                        onShowInChat={() => props.onShowInChat(image.itemId)}
                      />
                    </View>
                  ))}
                </MarkdownImageAvailableWidthContext>
              </View>
            )}
            {activity.sharedVisuals.length > 0 ? (
              <View className="gap-2 rounded-2xl border border-border-subtle bg-grouped-card p-3.5">
                <Text className="font-acvila-semibold text-xs text-foreground">
                  <T>Shared visuals</T>
                </Text>
                {activity.sharedVisuals.map((visual) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: opened === visual.id }}
                    onPress={() =>
                      setOpened((current) => (current === visual.id ? null : visual.id))
                    }
                    key={visual.id}
                    className="flex-row items-center justify-between gap-2 border-t border-border-subtle pt-2"
                  >
                    <Text numberOfLines={1} className="flex-1 font-sans text-xs text-foreground">
                      {visual.title}
                    </Text>
                    <Text className="font-sans text-xs text-foreground-muted">
                      {formatTime(visual.createdAt)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {width > 0 &&
              activity.sharedVisuals.map((visual) =>
                opened !== visual.id ? null : visual.kind === "html-render" ? (
                  <ThreadHtmlRender
                    key={visual.id}
                    environmentId={environmentId}
                    threadId={threadId}
                    render={visual.render}
                    frameWidth={width}
                    iconColor={iconColor}
                  />
                ) : (
                  <ThreadMcpApp
                    key={visual.id}
                    environmentId={environmentId}
                    threadId={visual.sourceThreadId}
                    conversationThreadId={threadId}
                    itemId={visual.itemId}
                    revision={visual.revision}
                    app={visual.app}
                    width={width}
                  />
                ),
              )}
          </View>
        )}
      </ScrollView>
      {away && tab === "activity" ? (
        <Pressable
          accessibilityRole="button"
          className="absolute right-5 size-11 items-center justify-center rounded-full border border-border-subtle bg-grouped-card"
          style={{ bottom: Math.max(insets.bottom, 16) }}
          accessibilityLabel={gt`Scroll to end`}
          onPress={() => {
            following.current = true;
            follow();
            setAway(false);
          }}
        >
          <Text className="text-lg text-foreground">↓</Text>
        </Pressable>
      ) : null}
      <FilePreviewModal source={preview} onRequestClose={() => setPreview(null)} />
    </Sheet>
  );
}
