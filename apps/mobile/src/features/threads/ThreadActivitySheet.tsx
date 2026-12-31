import { useAtomValue } from "@effect/atom-react";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import { type RunId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { useNavigation } from "@react-navigation/native";
import { msg, useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { EmptyState } from "../../components/ui/EmptyState";
import { FilePreviewModal, type FilePreviewSource } from "../../components/ui/FilePreviewModal";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Sheet } from "../../components/ui/Sheet";
import { environmentThreadDetails } from "../../state/threads";
import { useTimelineVisibleTurnItems } from "../../state/use-thread-detail";
import { openSettings } from "../settings/settings-navigation";
import { useCommandOutputStreaming } from "./thread-command-output";
import { ActivityTurnCard } from "./ThreadActivityFeed";
import { ThreadLibrary } from "./ThreadLibrary";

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
  const insets = useSafeAreaInsets();
  const [preview, setPreview] = useState<FilePreviewSource | null>(null);
  const { environmentId, threadId } = props.detailRef;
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
      <View className="px-5 pb-3 pt-1">
        <SegmentedControl
          role="tab"
          options={[
            { value: "details", label: gt`Details` },
            { value: "activity", label: gt`Activity` },
            { value: "library", label: gt`Library` },
          ]}
          selected={tab}
          onSelect={(next) => {
            following.current = true;
            setAway(false);
            setTab(next);
          }}
        />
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
            <EmptyState
              variant="plain"
              title={gt`No activity yet`}
              detail={gt`Everything the agent does for you shows up here, step by step.`}
            />
          ) : (
            activity.turns.map((turn) => {
              const expanded =
                expandedTurns.get(turn.key) ?? (turn.active || turn === activity.turns.at(-1));
              return (
                <ActivityTurnCard
                  key={turn.key}
                  turn={turn}
                  expanded={expanded}
                  onToggle={() =>
                    setExpandedTurns((current) => new Map(current).set(turn.key, !expanded))
                  }
                  threadRef={props.detailRef}
                  streams={streams}
                  onShowInChat={(itemId) => props.onShowInChat(TurnItemId.make(itemId))}
                />
              );
            })
          )
        ) : (
          <ThreadLibrary
            activity={activity}
            threadRef={props.detailRef}
            workspaceRoot={props.workspaceRoot}
            history={history}
            onPreview={setPreview}
            onShowInChat={props.onShowInChat}
          />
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
          <SymbolView
            name="arrow.down"
            size={18}
            type="monochrome"
            tintColorClassName="accent-icon"
          />
        </Pressable>
      ) : null}
      <FilePreviewModal source={preview} onRequestClose={() => setPreview(null)} />
    </Sheet>
  );
}
