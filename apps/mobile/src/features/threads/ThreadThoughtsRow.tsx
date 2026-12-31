import { messagePreviewLine } from "@novnski/client-runtime/work-log/presentation";
import type {
  ThreadFeedActivity,
  ThreadFeedEntry,
} from "@novnski/client-runtime/work-log/thread-feed";
import { graphemePrefix } from "@novnski/shared/graphemes";
import { part, plural, T, useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";

// Longer than the lines a folded bubble shows, so "Read more" always has more to show.
const FOLDED_THOUGHT_LENGTH = 220;
const PREVIEW_MAX_LENGTH = 500;

/** What the agent was thinking between two messages, as a quieter message of its own. */
export function ThreadThoughtsRow(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "thoughts" }>;
  readonly renderThought: (activity: ThreadFeedActivity) => ReactNode;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  const { activities, expanded } = props.entry;
  const latest = activities.at(-1)!;
  const detail = latest.workEntry.detail ?? "";
  const folds =
    activities.length > 1 || latest.fetchesDetail || detail.trim().length > FOLDED_THOUGHT_LENGTH;
  return (
    <View className="mx-1 mb-1 max-w-full self-start rounded-3xl rounded-bl-lg bg-grouped-card/60 px-3.5 py-2">
      <Text className="mb-0.5 font-acvila-medium text-xs text-foreground-muted">
        {gt`${plural(
          { count: activities.length },
          {
            one: "Thought",
            other: part`${{ count: activities.length }} thoughts`,
          },
        )}`}
      </Text>
      {folds && !expanded ? (
        <Text numberOfLines={4} className="font-sans text-base text-foreground-secondary">
          {messagePreviewLine(graphemePrefix(detail, PREVIEW_MAX_LENGTH))}
        </Text>
      ) : (
        <View className="gap-3">
          {activities.map((activity) => (
            <View key={activity.id}>{props.renderThought(activity)}</View>
          ))}
        </View>
      )}
      {folds ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={8}
          onPress={props.onToggle}
          className="min-h-8 justify-center self-start active:opacity-70"
        >
          <Text className="font-acvila-semibold text-sm text-foreground-muted">
            {expanded ? <T>Show less</T> : <T>Read more</T>}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
