import { useAtomValue } from "@effect/atom-react";
import { chatScreenStatus } from "@novnski/client-runtime/state/chat-header-status";
import type { EnvironmentThreadShell } from "@novnski/client-runtime/state/shell";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import { type RunId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import type { ServerProvider } from "@novnski/contracts/server";
import { useNavigation } from "@react-navigation/native";
import { msg, useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProviderIcon } from "../../components/ProviderIcon";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { EmptyState } from "../../components/ui/EmptyState";
import { FilePreviewModal, type FilePreviewSource } from "../../components/ui/FilePreviewModal";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Sheet } from "../../components/ui/Sheet";
import { useNowMinuteMs } from "../../lib/clock";
import { cn } from "../../lib/cn";
import { environmentThreadDetails } from "../../state/threads";
import { useTimelineVisibleTurnItems } from "../../state/use-thread-detail";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { openSettings } from "../settings/settings-navigation";
import { useCommandOutputStreaming } from "./thread-command-output";
import { ThreadStatusLine, type ThreadStatusLineModel } from "./thread-context-divider";
import { ActivityTurnCard } from "./ThreadActivityFeed";
import { ThreadLibrary } from "./ThreadLibrary";

const STATUS_TONES = {
  live: "text-primary-text",
  attention: "text-warning-foreground",
  problem: "text-danger-foreground",
  quiet: "text-foreground-muted",
} as const;

export function ThreadActivitySheet(props: {
  readonly initialTab: "details" | "activity";
  readonly detailRef: ScopedThreadRef;
  readonly activeRunId: RunId | null;
  readonly isWorking: boolean;
  readonly workspaceRoot?: string | null;
  readonly thread: EnvironmentThreadShell;
  readonly provider: ServerProvider | null;
  /** Commands that outlived their turn, with the way to stop them. */
  readonly work: ThreadStatusLineModel | null;
  readonly onShowInChat: (itemId: TurnItemId) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const iconColor = useAppearancePreferences().themeVariables["--color-icon-subtle"];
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

  const work = tab === "activity" ? props.work : null;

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
          paddingBottom: work ? 12 : Math.max(24, insets.bottom),
        }}
      >
        {tab === "details" ? (
          <View className="gap-4">
            <ContactCard thread={props.thread} provider={props.provider} />
            <View className="overflow-hidden rounded-3xl border border-border-subtle bg-grouped-card py-1">
              {[
                {
                  icon: "folder" as const,
                  title: gt`Files`,
                  open: () => navigation.navigate("ThreadFiles", { environmentId, threadId }),
                },
                {
                  icon: "file.diff" as const,
                  title: gt`Changes`,
                  open: () => navigation.navigate("ThreadReview", { environmentId, threadId }),
                },
                {
                  icon: "arrow.triangle.branch" as const,
                  title: gt`Git`,
                  open: () => navigation.navigate("GitOverview", { environmentId, threadId }),
                },
                {
                  icon: "robot" as const,
                  title: gt`Agents`,
                  open: () => navigation.navigate("ThreadAgents", { environmentId, threadId }),
                },
                {
                  icon: "calendar.badge.clock" as const,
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
                  className="min-h-12 flex-row items-center gap-3 px-4 active:bg-subtle"
                >
                  <SymbolView
                    name={item.icon}
                    size={18}
                    type="monochrome"
                    tintColorClassName="accent-icon-muted"
                  />
                  <Text className="min-w-0 flex-1 text-sm font-acvila-medium text-foreground">
                    {item.title}
                  </Text>
                  <SymbolView
                    name="chevron.right"
                    size={12}
                    type="monochrome"
                    tintColorClassName="accent-icon-subtle"
                  />
                </Pressable>
              ))}
            </View>
            {props.workspaceRoot ? (
              <Text className="px-4 text-xs text-foreground-muted" numberOfLines={2}>
                {props.workspaceRoot}
              </Text>
            ) : null}
          </View>
        ) : tab === "activity" ? (
          props.isWorking && !activity.turns.length ? (
            <Text className="text-sm text-foreground-muted">{m(msg("Working…"))}</Text>
          ) : activity.turns.length === 0 ? (
            <EmptyState
              variant="plain"
              icon="list.bullet"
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
      {work ? (
        <View
          className="border-t border-border-subtle px-5 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom - 12, 4) }}
        >
          <ThreadStatusLine
            line={{
              ...work,
              onOpen: () => {
                props.onClose();
                work.onOpen?.();
              },
            }}
            iconColor={iconColor}
          />
        </View>
      ) : null}
      {away && tab === "activity" ? (
        <Pressable
          accessibilityRole="button"
          className="absolute right-5 size-11 items-center justify-center rounded-full border border-border-subtle bg-grouped-card"
          style={{ bottom: Math.max(insets.bottom, 16) + (work ? 48 : 0) }}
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

/** Who this chat is with, as a messaging app opens a contact. */
function ContactCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly provider: ServerProvider | null;
}) {
  const m = useMessages();
  const { label, tone } = chatScreenStatus(props.thread, m, useNowMinuteMs());
  return (
    <View className="items-center gap-0.5 px-4 pb-1 pt-2">
      <View className="mb-2 size-16 items-center justify-center rounded-full border border-border-subtle bg-grouped-card">
        {props.provider ? (
          <ProviderIcon
            provider={props.provider.driver}
            iconUrl={props.provider.iconUrl}
            size={32}
          />
        ) : (
          <SymbolView
            name="robot"
            size={28}
            type="monochrome"
            tintColorClassName="accent-icon-muted"
          />
        )}
      </View>
      <Text
        numberOfLines={3}
        className="text-center font-acvila-semibold text-lg leading-snug text-foreground"
      >
        {props.thread.title}
      </Text>
      {label ? (
        <Text className={cn("text-center text-sm", STATUS_TONES[tone])}>{label}</Text>
      ) : null}
    </View>
  );
}
