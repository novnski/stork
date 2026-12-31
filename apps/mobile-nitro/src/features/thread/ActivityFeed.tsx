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
import { formatMessageTimestamp } from "@novnski/shared/messageTimestamp";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import * as Atom from "effect/reactivity/Atom";
import { msg } from "gt-i18n";
import { useState } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { useSecondClock } from "../../lib/useSecondClock.ts";
import { environmentThreadDetails } from "../../state/threads.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { TypingDots } from "../../ui/TypingDots.tsx";
import { CommandOutput } from "./ThreadBackgroundWorkScreen.tsx";

const noStreamingText = Atom.make<string | null>(null);

const ROW = {
  minHeight: 44,
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  paddingHorizontal: 8,
  paddingVertical: 4,
} as const;
const ROW_ICON = {
  width: 28,
  height: 28,
  alignItems: "center",
  justifyContent: "center",
} as const;

interface ActivityFeedContext {
  readonly threadRef: ScopedThreadRef;
  readonly streams: boolean;
  readonly onShowInChat: (itemId: string) => void;
}

type RowProps = ActivityFeedContext & { readonly active: boolean };

function RowIcon(props: { readonly name: string; readonly tone?: "failed" | "live" }) {
  const theme = useTheme();
  return (
    <View
      layout={ROW_ICON}
      style={{
        background: props.tone === "failed" ? theme.dangerBackground : theme.subtle,
        cornerRadius: 14,
      }}
    >
      <Icon
        name={props.name}
        size={14}
        color={
          props.tone === "failed"
            ? theme.danger
            : props.tone === "live"
              ? theme.primaryText
              : theme.iconMuted
        }
      />
    </View>
  );
}

/** Something said during the turn. The chat holds the full message, so this one leads there. */
function ActivityMessage({
  message,
  threadRef,
  onShowInChat,
}: RowProps & { readonly message: ThreadActivityMessage }) {
  const theme = useTheme();
  const liveText = useAtomValue(
    message.streaming
      ? environmentThreadDetails.assistantMessageTextAtom(threadRef, message.id)
      : noStreamingText,
  );
  return (
    <Pressable
      onPress={() => onShowInChat(message.id)}
      layout={{
        alignSelf: message.user ? "flex-end" : "flex-start",
        maxWidth: "92%",
        marginVertical: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        gap: 6,
      }}
      style={{ background: message.user ? theme.userBubble : theme.subtle, cornerRadius: 16 }}
    >
      <Text
        fontSize={14}
        lineHeight={20}
        color={message.user ? theme.userBubbleForeground : theme.foreground}
        numberOfLines={3}
      >
        {activityMessagePreview(liveText ?? message.text)}
      </Text>
      {message.streaming ? (
        <TypingDots small color={theme.tertiary} highlight={theme.foreground} />
      ) : null}
    </Pressable>
  );
}

function ActivityStepRow({
  threadRef,
  active,
  streams,
  step,
}: RowProps & { readonly step: ThreadActivityStep }) {
  const theme = useTheme();
  const m = useMessages();
  const [expanded, setExpanded] = useState(false);
  const { running, streamingThought, streamOutput, output, detail } = activityStepPresentation(
    step,
    active,
    expanded,
    streams,
  );
  const { item } = step.projectedItem;
  const open = running || expanded;
  const liveText = useAtomValue(
    streamingThought
      ? environmentThreadDetails.reasoningTextAtom(threadRef, step.id)
      : noStreamingText,
  );
  return (
    <View
      layout={{ paddingBottom: open ? 8 : 0 }}
      style={{ background: open ? theme.subtle : "transparent", cornerRadius: 16 }}
    >
      <Pressable onPress={() => setExpanded(!expanded)} layout={ROW}>
        <RowIcon
          name={ACTIVITY_STEP_SYMBOLS[step.kind]}
          {...(step.failed
            ? { tone: "failed" as const }
            : running
              ? { tone: "live" as const }
              : null)}
        />
        <Text
          layout={{ flex: 1, minWidth: 0 }}
          fontSize={14}
          lineHeight={20}
          color={step.failed ? theme.danger : open ? theme.foreground : theme.secondary}
          numberOfLines={expanded ? 0 : streamingThought ? 3 : 1}
        >
          {streamingThought
            ? liveText
              ? activityMessagePreview(liveText)
              : m(msg("Thinking"))
            : step.label}
        </Text>
        {running ? (
          <TypingDots small color={theme.tertiary} highlight={theme.primaryText} />
        ) : (
          <Icon
            name={expanded ? "chevron.down" : "chevron.right"}
            size={12}
            color={theme.iconSubtle}
          />
        )}
      </Pressable>
      {detail ? (
        <Text
          fontSize={12}
          color={theme.muted}
          numberOfLines={expanded ? 0 : 2}
          layout={{ paddingHorizontal: 12 }}
        >
          {detail}
        </Text>
      ) : null}
      {streamOutput ? (
        <View layout={{ paddingHorizontal: 8, paddingTop: 4 }}>
          <CommandOutput
            environmentId={threadRef.environmentId}
            threadId={step.sourceThreadId}
            itemId={step.itemId}
          />
        </View>
      ) : null}
      {output ? (
        <Text
          fontSize={12}
          color={theme.secondary}
          numberOfLines={expanded ? 0 : 4}
          layout={{ paddingHorizontal: 12, paddingTop: 4 }}
        >
          {output}
        </Text>
      ) : null}
      {open && item.type === "todo_list"
        ? item.steps.map((task) => (
            <Text
              key={task.id}
              fontSize={14}
              color={task.status === "running" ? theme.foreground : theme.secondary}
              numberOfLines={0}
              layout={{ paddingHorizontal: 12, paddingBottom: 4 }}
            >
              {(task.status === "completed" ? "✓  " : task.status === "running" ? "◉  " : "○  ") +
                task.text}
            </Text>
          ))
        : null}
    </View>
  );
}

function ActivityRow({ row, ...props }: RowProps & { readonly row: ThreadActivityRow }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  if (row.kind === "message") return <ActivityMessage message={row} {...props} />;
  if (row.kind !== "group") return <ActivityStepRow step={row} {...props} />;
  return (
    <View>
      <Pressable onPress={() => setExpanded(!expanded)} layout={ROW}>
        <RowIcon name={ACTIVITY_STEP_SYMBOLS.group} />
        <Text layout={{ flex: 1, minWidth: 0 }} fontSize={14} color={theme.muted} numberOfLines={1}>
          {row.label}
        </Text>
        <Icon
          name={expanded ? "chevron.down" : "chevron.right"}
          size={12}
          color={theme.iconSubtle}
        />
      </Pressable>
      {expanded
        ? row.steps.map((step) => <ActivityStepRow key={step.id} step={step} {...props} />)
        : null}
    </View>
  );
}

function TurnFacts(props: {
  readonly turn: ThreadActivityTurn;
  readonly threadRef: ScopedThreadRef;
}) {
  const { turn } = props;
  const theme = useTheme();
  const m = useMessages();
  const now = toServerClock(props.threadRef.environmentId, useSecondClock(turn.active));
  const duration = turn.active ? now - Date.parse(turn.startedAt) : turn.durationMs;
  const facts = [
    ...(turn.active || !turn.title ? [] : [formatMessageTimestamp(turn.startedAt)]),
    activityStepCount(turn.stepCount, m),
    ...(duration === null ? [] : [formatDuration(duration, m)]),
  ].join(" · ");
  return (
    <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {turn.active ? (
        <Text fontSize={12} fontWeight="semibold" color={theme.primaryText}>
          {m(msg("Live"))}
        </Text>
      ) : null}
      <Text fontSize={12} color={theme.muted}>
        {facts}
      </Text>
      {turn.failedCount > 0 ? (
        <Text fontSize={12} color={theme.danger}>
          {activityFailedCount(turn.failedCount, m)}
        </Text>
      ) : null}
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
  const theme = useTheme();
  return (
    <View
      layout={{ borderWidth: 1, overflow: "hidden" }}
      style={{ background: theme.groupedCard, borderColor: theme.borderSubtle, cornerRadius: 22 }}
    >
      <Pressable
        onPress={onToggle}
        layout={{
          flexDirection: "row",
          alignItems: "flex-start",
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <View layout={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text
            fontSize={14}
            lineHeight={20}
            fontWeight="semibold"
            color={theme.foreground}
            numberOfLines={2}
          >
            {turn.title || formatMessageTimestamp(turn.startedAt)}
          </Text>
          <TurnFacts turn={turn} threadRef={props.threadRef} />
        </View>
        <View layout={{ paddingTop: 4 }}>
          <Icon
            name={expanded ? "chevron.up" : "chevron.down"}
            size={14}
            color={theme.iconSubtle}
          />
        </View>
      </Pressable>
      {expanded ? (
        <View layout={{ paddingHorizontal: 8, paddingBottom: 8 }}>
          {turn.rows.map((row) => (
            <ActivityRow key={row.id} row={row} active={turn.active} {...props} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
