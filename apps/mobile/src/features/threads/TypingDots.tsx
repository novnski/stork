import { useIsFocused } from "@react-navigation/native";
import { View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { usePaneRole } from "../../components/ui/Pane";
import { useAppActive } from "../../lib/appState";
import { cn } from "../../lib/cn";

const DOT_DELAYS_MS = [0, 160, 320];

/** The three dots of someone typing. `className` colors them. */
export function TypingDots(props: {
  readonly className: string;
  readonly still?: boolean;
  readonly small?: boolean;
}) {
  const reduced = useReducedMotion();
  const active = useAppActive();
  const focused = useIsFocused();
  // Android's sidebar list is never the focused route.
  const pane = usePaneRole();
  const moves = active && (focused || pane === "sidebar") && !reduced && props.still !== true;
  return (
    <View className={cn("flex-row items-center", props.small ? "gap-[3px]" : "gap-1")}>
      {DOT_DELAYS_MS.map((delay) => (
        <Animated.View
          key={delay}
          className={cn("rounded-full", props.small ? "size-1" : "size-1.5", props.className)}
          style={{
            animationName: {
              "0%": { opacity: 0.45, transform: [{ translateY: 0 }] },
              "30%": { opacity: 1, transform: [{ translateY: props.small ? -2 : -3 }] },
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
  );
}
