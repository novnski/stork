import type { ThreadFeedEntry } from "@novnski/client-runtime/work-log/thread-feed";
import { Pressable } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { TypingDots } from "./TypingDots";

/** The agent typing: the same three dots whatever it does, with a few words on what that is. */
export function ThreadTypingBubble(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "chat-presence" }>;
  readonly onPress: (() => void) | undefined;
}) {
  const { label, phase } = props.entry;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={props.onPress}
      className="mx-1 my-1 min-h-11 max-w-full flex-row items-center gap-2.5 self-start rounded-3xl rounded-bl-lg bg-grouped-card px-3.5 active:opacity-70"
    >
      <TypingDots className="bg-foreground-muted" still={phase === "waiting-user"} />
      {/* The words of the reply being written are right above. */}
      {phase === "writing" ? null : (
        <Text numberOfLines={1} className="shrink font-sans text-sm text-foreground-muted">
          {label}
        </Text>
      )}
    </Pressable>
  );
}
