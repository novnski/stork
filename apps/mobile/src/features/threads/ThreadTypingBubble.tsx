import type { ThreadFeedEntry } from "@novnski/client-runtime/work-log/thread-feed";
import { useIsFocused } from "@react-navigation/native";
import { Pressable, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { AppText as Text } from "../../components/ui/AppText";
import { useAppActive } from "../../lib/appState";

const DOT_DELAYS_MS = [0, 160, 320];

/** The agent typing: the same three dots whatever it does, with a few words on what that is. */
export function ThreadTypingBubble(props: {
  readonly entry: Extract<ThreadFeedEntry, { type: "chat-presence" }>;
  readonly onPress: (() => void) | undefined;
}) {
  const { label, phase } = props.entry;
  const reduced = useReducedMotion();
  const active = useAppActive();
  const focused = useIsFocused();
  const moves = active && focused && !reduced && phase !== "waiting-user";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={props.onPress}
      className="mx-1 my-1 min-h-11 max-w-full flex-row items-center gap-2.5 self-start rounded-3xl rounded-bl-lg bg-grouped-card px-3.5 active:opacity-70"
    >
      <View className="flex-row items-center gap-1">
        {DOT_DELAYS_MS.map((delay) => (
          <Animated.View
            key={delay}
            className="size-1.5 rounded-full bg-foreground-muted"
            style={{
              animationName: {
                "0%": { opacity: 0.45, transform: [{ translateY: 0 }] },
                "30%": { opacity: 1, transform: [{ translateY: -3 }] },
                "60%": { opacity: 0.45, transform: [{ translateY: 0 }] },
                "100%": { opacity: 0.45, transform: [{ translateY: 0 }] },
              },
              animationDuration: 1200,
              animationDelay: delay,
              animationIterationCount: "infinite",
              animationTimingFunction: "ease-in-out",
              animationPlayState: moves ? "running" : "paused",
            }}
          />
        ))}
      </View>
      {/* The words of the reply being written are right above. */}
      {phase === "writing" ? null : (
        <Text numberOfLines={1} className="shrink font-sans text-sm text-foreground-muted">
          {label}
        </Text>
      )}
    </Pressable>
  );
}
