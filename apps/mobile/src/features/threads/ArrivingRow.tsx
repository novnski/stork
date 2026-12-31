import { useState, type ReactNode } from "react";
import Animated, {
  Easing,
  withTiming,
  type EntryAnimationsValues,
  type EntryExitAnimationFunction,
} from "react-native-reanimated";

import { readReduceMotionEnabled } from "../../lib/appState";

const TALL_ROW_PX = 180;
const RISE = Easing.bezier(0.22, 1.12, 0.36, 1);

const sentEntering: EntryExitAnimationFunction = () => {
  "worklet";
  const timing = { duration: 420, easing: RISE };
  return {
    initialValues: { opacity: 0.35, transform: [{ translateY: 64 }] },
    animations: {
      opacity: withTiming(1, timing),
      transform: [{ translateY: withTiming(0, timing) }],
    },
  };
};

const receivedEntering = (values: EntryAnimationsValues) => {
  "worklet";
  const { targetWidth, targetHeight } = values;
  const tall = targetHeight >= TALL_ROW_PX;
  const scale = tall ? 1 : 0.72;
  const timing = { duration: tall ? 260 : 340, easing: RISE };
  return {
    initialValues: {
      opacity: 0,
      transform: [
        // Scaling is about the center, so this shift keeps the bottom left corner in place.
        { translateX: ((scale - 1) * targetWidth) / 2 },
        { translateY: ((1 - scale) * targetHeight) / 2 + (tall ? 16 : 6) },
        { scale },
      ],
    },
    animations: {
      opacity: withTiming(1, timing),
      transform: [
        { translateX: withTiming(0, timing) },
        { translateY: withTiming(0, timing) },
        { scale: withTiming(1, timing) },
      ],
    },
  };
};

/** Plays a row's entrance if it just arrived; a row the list only scrolled to is left alone. */
export function ArrivingRow(props: {
  readonly isArriving: (rowId: string) => boolean;
  readonly rowId: string;
  readonly sent: boolean;
  readonly children: ReactNode;
}) {
  const [arrives] = useState(() => !readReduceMotionEnabled() && props.isArriving(props.rowId));
  if (!arrives) return props.children;
  return (
    <Animated.View entering={props.sent ? sentEntering : receivedEntering}>
      {props.children}
    </Animated.View>
  );
}
