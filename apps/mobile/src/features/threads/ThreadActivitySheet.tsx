import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import type { RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { part, plural, T, useGT, useMessages, Var } from "gt-react-native";
import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import { ThreadMarkdownImage, MarkdownImageAvailableWidthContext } from "./ThreadMarkdownImage";
import { FilePreviewModal, type FilePreviewSource } from "../../components/ui/FilePreviewModal";
import { ThreadHtmlRender } from "./HtmlRenderWebView";
import { ThreadMcpApp } from "./McpAppWebView";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { Sheet } from "../../components/ui/Sheet";
import { useTimelineVisibleTurnItems } from "../../state/use-thread-detail";

export function ThreadActivitySheet(props: {
  readonly detailRef: ScopedThreadRef;
  readonly activeRunId: RunId | null;
  readonly isWorking: boolean;
  readonly workspaceRoot?: string | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const [preview, setPreview] = useState<FilePreviewSource | null>(null);
  const [width, setWidth] = useState(0);
  const [opened, setOpened] = useState<string | null>(null);
  const { environmentId, threadId } = props.detailRef;
  const iconColor = useAppearancePreferences().themeVariables["--color-icon-subtle"];
  const [tab, setTab] = useState<"activity" | "library" | "details">("details");
  const [expandedTurns, setExpandedTurns] = useState<ReadonlySet<string>>(() => new Set());
  const toggleTurn = (key: string) =>
    setExpandedTurns((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const visibleTurnItems = useTimelineVisibleTurnItems(props.detailRef);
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
          className={`rounded-full border px-3.5 py-1.5 ${tab === "details" ? "border-border-strong bg-surface-elevated" : "border-border-subtle bg-transparent"}`}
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
          onPress={() => setTab("activity")}
          className={`rounded-full border px-3.5 py-1.5 ${
            tab === "activity"
              ? "border-border-strong bg-surface-elevated"
              : "border-border-subtle bg-transparent"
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
          className={`rounded-full border px-3.5 py-1.5 ${
            tab === "library"
              ? "border-border-strong bg-surface-elevated"
              : "border-border-subtle bg-transparent"
          }`}
        >
          <Text
            className={`font-acvila-medium text-xs ${
              tab === "library" ? "text-foreground" : "text-foreground-muted"
            }`}
          >
            <T>
              Library (
              <Var>
                {activity.viewedImages.length +
                  activity.sharedVisuals.length +
                  activity.uploads.length}
              </Var>
              )
            </T>
          </Text>
        </Pressable>
      </View>

      <ScrollView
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
            ].map((item) => (
              <Pressable
                key={item.title}
                accessibilityRole="button"
                onPress={() => {
                  props.onClose();
                  item.open();
                }}
                className="rounded-2xl border border-border-subtle bg-surface-elevated px-4 py-3"
              >
                <Text className="text-sm font-acvila-medium text-foreground">{item.title}</Text>
              </Pressable>
            ))}
          </View>
        ) : tab === "activity" ? (
          activity.turns.length === 0 ? (
            <View className="rounded-2xl border border-border-subtle bg-surface-elevated px-4 py-6">
              <Text className="text-center font-sans text-sm text-foreground-muted">
                <T>Tool calls, file reads, commands, and reasoning will appear here by turn.</T>
              </Text>
            </View>
          ) : (
            activity.turns.map((turn) => {
              const expanded = expandedTurns.has(turn.key);
              const duration = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;
              return (
                <View
                  key={turn.key}
                  className={
                    expanded
                      ? "gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5"
                      : "rounded-2xl border border-border-subtle bg-surface-elevated px-3.5"
                  }
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => toggleTurn(turn.key)}
                    className={expanded ? "gap-2" : "min-h-11 justify-center gap-1 py-2"}
                  >
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="font-acvila-semibold text-xs text-foreground">
                        {expanded ? "⌄  " : "›  "}
                        {turn.active ? (
                          <T>
                            Turn <Var>{turn.turnNumber}</Var> · Live
                          </T>
                        ) : (
                          <T>
                            Turn <Var>{turn.turnNumber}</Var>
                          </T>
                        )}
                      </Text>
                      <Text className="font-sans text-xs text-foreground-muted">
                        {gt`${plural(
                          { count: turn.stepCount },
                          {
                            one: part`${{ count: turn.stepCount }} step`,
                            other: part`${{ count: turn.stepCount }} steps`,
                          },
                        )}`}
                        {duration ? ` · ${duration}` : ""}
                      </Text>
                    </View>
                    {turn.promptPreview ? (
                      <Text numberOfLines={1} className="font-sans text-xs text-foreground-muted">
                        {turn.promptPreview}
                      </Text>
                    ) : null}
                  </Pressable>
                  {expanded && (
                    <View className="gap-1.5 border-t border-border-subtle pt-2">
                      {turn.steps.map((step) => (
                        <View key={step.id} className="items-start gap-1.5 py-1">
                          <Text
                            className={`font-sans text-xs ${
                              step.failed
                                ? "text-danger-foreground"
                                : step.status === "inProgress"
                                  ? "font-acvila-medium text-foreground"
                                  : "text-foreground-secondary"
                            }`}
                          >
                            {step.label}
                          </Text>
                          {step.projectedItem.item.type === "todo_list" &&
                            step.projectedItem.item.steps.map((task) => (
                              <Text
                                key={task.id}
                                className="font-sans text-sm text-foreground-secondary"
                              >
                                {(task.status === "completed"
                                  ? "✓  "
                                  : task.status === "running"
                                    ? "◉  "
                                    : "○  ") + task.text}
                              </Text>
                            ))}
                        </View>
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
            <View className="gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5">
              <Text className="font-acvila-semibold text-xs text-foreground">
                <T>Viewed by agent</T>
              </Text>
              {activity.viewedImages.length === 0 ? (
                <Text className="font-sans text-xs text-foreground-muted">
                  <T>Images the agent reads or captures appear here.</T>
                </Text>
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
                            <Text className="text-xs text-foreground-muted" numberOfLines={1}>
                              {image.label}
                            </Text>
                          </View>
                        )
                      );
                    })}
                </MarkdownImageAvailableWidthContext>
              )}
            </View>
            {activity.uploads.length > 0 && width > 0 && (
              <View className="gap-2">
                <Text className="font-acvila-semibold text-sm text-foreground">
                  <T>Attachments</T>
                </Text>
                <MarkdownImageAvailableWidthContext value={width}>
                  {activity.uploads.map((image) => (
                    <ThreadMarkdownImage
                      key={image.id}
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
                  ))}
                </MarkdownImageAvailableWidthContext>
              </View>
            )}
            {activity.sharedVisuals.length > 0 ? (
              <View className="gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5">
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
                      <T>
                        Turn <Var>{visual.turnNumber}</Var>
                      </T>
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
      <FilePreviewModal source={preview} onRequestClose={() => setPreview(null)} />
    </Sheet>
  );
}
