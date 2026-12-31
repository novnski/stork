import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@novnski/client-runtime/clock";
import {
  ACTIVITY_STEP_SYMBOLS,
  activityFailedCount,
  activityMessagePreview,
  activityStepCount,
  activityStepPresentation,
  type ThreadActivityMessage,
  type ThreadActivityRow,
  type ThreadActivityStep,
  type ThreadActivityTurn,
} from "@novnski/client-runtime/work-log/thread-activity";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg, useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { type AppSymbolName, SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { environmentThreadDetails } from "../../state/threads";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { ThreadCommandOutput } from "./thread-command-output";
import { TypingDots } from "./TypingDots";
import { useMessageTimeFormatter } from "./useMessageTimeFormatter";
import { useVisibleSecondClock } from "./use-visible-second-clock";

interface ActivityFeedContext {
  readonly threadRef: ScopedThreadRef;
  readonly streams: boolean;
  readonly onShowInChat: (itemId: string) => void;
}

type RowProps = ActivityFeedContext & { readonly active: boolean };

function LiveDuration({ threadRef, startedAt }: { threadRef: ScopedThreadRef; startedAt: string }) {
  const now = toServerClock(threadRef.environmentId, useVisibleSecondClock(true));
  return formatDuration(now - Date.parse(startedAt), useMessages());
}

/** What a running message or thought says so far, as one plain line. */
function StreamedPreview(props: {
  readonly threadRef: ScopedThreadRef;
  readonly id: string;
  readonly reasoning: boolean;
}) {
  const m = useMessages();
  const text = useAtomValue(
    props.reasoning
      ? environmentThreadDetails.reasoningTextAtom(props.threadRef, props.id)
      : environmentThreadDetails.assistantMessageTextAtom(props.threadRef, props.id),
  );
  if (text) return activityMessagePreview(text);
  return props.reasoning ? m(msg("Thinking")) : null;
}

function RowIcon(props: { readonly name: AppSymbolName; readonly tone?: "failed" | "live" }) {
  return (
    <View
      className={cn(
        "size-7 items-center justify-center rounded-full",
        props.tone === "failed" ? "bg-danger" : "bg-subtle",
      )}
    >
      <SymbolView
        name={props.name}
        size={14}
        type="monochrome"
        tintColorClassName={
          props.tone === "failed"
            ? "accent-danger-foreground"
            : props.tone === "live"
              ? "accent-primary-text"
              : "accent-icon-muted"
        }
      />
    </View>
  );
}

function RowChevron({ expanded }: { readonly expanded: boolean }) {
  return (
    <SymbolView
      name={expanded ? "chevron.down" : "chevron.right"}
      size={12}
      type="monochrome"
      tintColorClassName="accent-icon-subtle"
    />
  );
}

/** Something said during the turn. The chat holds the full message, so this one leads there. */
function ActivityMessage({
  message,
  threadRef,
  onShowInChat,
}: Pick<ActivityFeedContext, "threadRef" | "onShowInChat"> & {
  readonly message: ThreadActivityMessage;
}) {
  const gt = useGT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={gt`Show in chat`}
      onPress={() => onShowInChat(message.id)}
      className={cn(
        "my-1.5 max-w-[92%] rounded-2xl px-3 py-2 active:opacity-70",
        message.user
          ? "self-end rounded-br-md bg-user-bubble"
          : "self-start rounded-bl-md bg-subtle",
      )}
    >
      <Text
        numberOfLines={3}
        className={cn("text-sm", message.user ? "text-user-bubble-foreground" : "text-foreground")}
      >
        {message.streaming ? (
          <StreamedPreview threadRef={threadRef} id={message.id} reasoning={false} />
        ) : (
          activityMessagePreview(message.text)
        )}
      </Text>
      {message.streaming ? (
        <View className="h-5 justify-center">
          <TypingDots small className="bg-foreground-muted" />
        </View>
      ) : null}
    </Pressable>
  );
}

function ActivityStepRow({
  threadRef,
  active,
  step,
  streams,
}: RowProps & { readonly step: ThreadActivityStep }) {
  const [expanded, setExpanded] = useState(false);
  const { themeAppearance } = useAppearancePreferences();
  const { running, streamingThought, streamOutput, output, detail } = activityStepPresentation(
    step,
    active,
    expanded,
    streams,
  );
  const { item } = step.projectedItem;
  const command = item.type === "command_execution";
  const open = running || expanded;
  return (
    <View className={cn("rounded-2xl", open && "bg-subtle pb-2")}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        className="min-h-11 flex-row items-center gap-2.5 px-2 py-1 active:opacity-70"
      >
        <RowIcon
          name={ACTIVITY_STEP_SYMBOLS[step.kind]}
          {...(step.failed
            ? { tone: "failed" as const }
            : running
              ? { tone: "live" as const }
              : null)}
        />
        <Text
          className={cn(
            "min-w-0 flex-1 text-sm",
            step.failed
              ? "text-danger-foreground"
              : open
                ? "text-foreground"
                : "text-foreground-secondary",
          )}
          numberOfLines={expanded ? 0 : streamingThought ? 3 : 1}
        >
          {streamingThought ? (
            <StreamedPreview threadRef={threadRef} id={step.id} reasoning />
          ) : (
            step.label
          )}
        </Text>
        {running ? (
          <TypingDots small className="bg-primary-text" />
        ) : (
          <RowChevron expanded={expanded} />
        )}
      </Pressable>
      {detail ? (
        <Text
          className={cn("px-3 text-xs text-foreground-muted", command && "font-mono")}
          numberOfLines={expanded ? 0 : 2}
        >
          {detail}
        </Text>
      ) : null}
      {streamOutput ? (
        <View className="px-2 pt-1">
          <ThreadCommandOutput
            environmentId={threadRef.environmentId}
            threadId={step.sourceThreadId}
            itemId={step.itemId}
            themeAppearance={themeAppearance}
          />
        </View>
      ) : null}
      {output ? (
        <Text
          className="px-3 pt-1 font-mono text-xs text-foreground-secondary"
          numberOfLines={expanded ? 0 : 4}
        >
          {output}
        </Text>
      ) : null}
      {open && item.type === "todo_list"
        ? item.steps.map((task) => (
            <Text key={task.id} className="px-3 pb-1 text-sm text-foreground-secondary">
              {(task.status === "completed" ? "✓  " : task.status === "running" ? "◉  " : "○  ") +
                task.text}
            </Text>
          ))
        : null}
    </View>
  );
}

function ActivityRow({ row, ...props }: RowProps & { readonly row: ThreadActivityRow }) {
  const [expanded, setExpanded] = useState(false);
  if (row.kind === "message") return <ActivityMessage message={row} {...props} />;
  if (row.kind !== "group") return <ActivityStepRow step={row} {...props} />;
  return (
    <View className={cn("rounded-2xl", expanded && "bg-subtle")}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        className="min-h-11 flex-row items-center gap-2.5 px-2 py-1 active:opacity-70"
      >
        <RowIcon name={ACTIVITY_STEP_SYMBOLS.group} />
        <Text className="min-w-0 flex-1 text-sm text-foreground-muted" numberOfLines={1}>
          {row.label}
        </Text>
        <RowChevron expanded={expanded} />
      </Pressable>
      {expanded
        ? row.steps.map((step) => <ActivityStepRow key={step.id} step={step} {...props} />)
        : null}
    </View>
  );
}

export function ActivityTurnCard({
  turn,
  expanded,
  onToggle,
  ...props
}: ActivityFeedContext & {
  readonly turn: ThreadActivityTurn;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const startedAt = useMessageTimeFormatter()(turn.startedAt);
  return (
    <View className="overflow-hidden rounded-3xl border border-border-subtle bg-grouped-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        className="flex-row items-start gap-2 px-4 py-3 active:bg-subtle"
      >
        <View className="min-w-0 flex-1 gap-0.5">
          <Text numberOfLines={2} className="font-acvila-medium text-sm text-foreground">
            {turn.title || startedAt}
          </Text>
          <Text className="text-xs text-foreground-muted" style={{ fontVariant: ["tabular-nums"] }}>
            {turn.active ? (
              <Text className="font-acvila-medium text-xs text-primary-text">{gt`Live`}</Text>
            ) : turn.title ? (
              startedAt
            ) : null}
            {turn.active || turn.title ? " · " : null}
            {activityStepCount(turn.stepCount, m)}
            {turn.active ? (
              <>
                {" · "}
                <LiveDuration threadRef={props.threadRef} startedAt={turn.startedAt} />
              </>
            ) : turn.durationMs !== null ? (
              ` · ${formatDuration(turn.durationMs, m)}`
            ) : null}
            {turn.failedCount > 0 ? (
              <>
                {" · "}
                <Text className="text-xs text-danger-foreground">
                  {activityFailedCount(turn.failedCount, m)}
                </Text>
              </>
            ) : null}
          </Text>
        </View>
        <View className="pt-1">
          <SymbolView
            name={expanded ? "chevron.up" : "chevron.down"}
            size={14}
            type="monochrome"
            tintColorClassName="accent-icon-subtle"
          />
        </View>
      </Pressable>
      {expanded ? (
        <View className="border-t border-border-subtle p-2">
          {turn.rows.map((row) => (
            <ActivityRow key={row.id} row={row} active={turn.active} {...props} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
