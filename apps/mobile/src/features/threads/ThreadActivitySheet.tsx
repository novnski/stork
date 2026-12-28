import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import type { RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { part, plural, T, useGT, useMessages, Var } from "gt-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text } from "../../components/ui/AppText";
import { Sheet } from "../../components/ui/Sheet";
import { useTimelineVisibleTurnItems } from "../../state/use-thread-detail";

export function ThreadActivitySheet(props: {
  readonly detailRef: ScopedThreadRef | null;
  readonly activeRunId: RunId | null;
  readonly isWorking: boolean;
  readonly workspaceRoot?: string | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"activity" | "library">("activity");
  const visibleTurnItems = useTimelineVisibleTurnItems(props.detailRef);
  const activity = deriveThreadActivity(visibleTurnItems, {
    activeRunId: props.activeRunId,
    isWorking: props.isWorking,
    workspaceRoot: props.workspaceRoot ?? undefined,
    resolve: m,
  });

  return (
    <Sheet title={gt`Activity`} onClose={props.onClose}>
      <View className="flex-row gap-2 px-5 pb-3 pt-1">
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
              Library (<Var>{activity.viewedImages.length + activity.sharedVisuals.length}</Var>)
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
        {tab === "activity" ? (
          activity.turns.length === 0 ? (
            <View className="rounded-2xl border border-border-subtle bg-surface-elevated px-4 py-6">
              <Text className="text-center font-sans text-sm text-foreground-muted">
                <T>Tool calls, file reads, commands, and reasoning will appear here by turn.</T>
              </Text>
            </View>
          ) : (
            activity.turns.map((turn) => {
              const duration = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;
              return (
                <View
                  key={turn.key}
                  className="gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="font-acvila-semibold text-xs text-foreground">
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
                  <View className="gap-1.5 border-t border-border-subtle pt-2">
                    {turn.steps.map((step) => (
                      <View key={step.id} className="flex-row items-start gap-2 py-0.5">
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
                      </View>
                    ))}
                  </View>
                </View>
              );
            })
          )
        ) : (
          <View className="gap-3">
            <View className="gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5">
              <Text className="font-acvila-semibold text-xs text-foreground">
                <T>Viewed by agent</T>
              </Text>
              {activity.viewedImages.length === 0 ? (
                <Text className="font-sans text-xs text-foreground-muted">
                  <T>Images the agent reads or captures appear here.</T>
                </Text>
              ) : (
                activity.viewedImages.map((image) => (
                  <View
                    key={image.id}
                    className="flex-row items-center justify-between gap-2 border-t border-border-subtle pt-2"
                  >
                    <Text numberOfLines={1} className="flex-1 font-mono text-xs text-foreground">
                      {image.label}
                    </Text>
                    <Text className="font-sans text-xs text-foreground-muted">
                      <T>
                        Turn <Var>{image.turnNumber}</Var>
                      </T>
                    </Text>
                  </View>
                ))
              )}
            </View>
            {activity.sharedVisuals.length > 0 ? (
              <View className="gap-2 rounded-2xl border border-border-subtle bg-surface-elevated p-3.5">
                <Text className="font-acvila-semibold text-xs text-foreground">
                  <T>Shared visuals</T>
                </Text>
                {activity.sharedVisuals.map((visual) => (
                  <View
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
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}
