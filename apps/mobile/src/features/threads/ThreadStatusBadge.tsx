import {
  mobileStatusGlyph,
  showsStatusText,
  STATUS_LABELS,
  type SidebarStatus,
  type SidebarStatusStyle,
} from "@novnski/client-runtime/sidebar-status";
import { useIsFocused } from "@react-navigation/native";
import { useMessages } from "gt-react-native";
import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { usePaneRole } from "../../components/ui/Pane";
import { useAppActive } from "../../lib/appState";
import { cn } from "../../lib/cn";
import { selectedThreadRowColors } from "./thread-list-row-appearance";

const busy = ["text-adaptive-sky-600-400", "accent-adaptive-sky-600-400"] as const;
const muted = ["text-foreground-muted", "accent-foreground-muted"] as const;
const warning = ["text-warning-foreground", "accent-warning-foreground"] as const;
const input = ["text-adaptive-indigo-600-300", "accent-adaptive-indigo-600-300"] as const;
const colors = {
  working: busy,
  preparing: busy,
  goal: busy,
  woke: busy,
  waiting: muted,
  connecting: muted,
  reconnecting: muted,
  offline: muted,
  pending: muted,
  approval: warning,
  limited: warning,
  input,
  action: input,
  request: ["text-adaptive-fuchsia-600-300", "accent-adaptive-fuchsia-600-300"],
  failed: ["text-danger-foreground", "accent-danger-foreground"],
  done: ["text-adaptive-emerald-700-300", "accent-adaptive-emerald-700-300"],
} as const;

function Motion(props: { animation: SidebarStatusStyle["animation"]; children: ReactNode }) {
  const reduced = useReducedMotion();
  const active = useAppActive();
  const focused = useIsFocused();
  const pane = usePaneRole();
  const rotate = props.animation === "spin" || props.animation === "orbit";
  return (
    <Animated.View
      style={{
        width: 14,
        height: 14,
        alignItems: "center",
        justifyContent: props.animation === "orbit" ? "flex-start" : "center",
        animationName: rotate
          ? { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } }
          : {
              from: {
                opacity: 0.5,
                transform: [{ scaleY: props.animation === "bars" ? 0.35 : 0.8 }],
              },
              to: { opacity: 1, transform: [{ scaleY: 1 }] },
            },
        animationDuration: rotate ? 1350 : 680,
        animationIterationCount: "infinite",
        animationDirection: rotate ? "normal" : "alternate",
        animationTimingFunction: rotate ? "linear" : "ease-in-out",
        animationPlayState:
          active && !reduced && (focused || pane === "sidebar") ? "running" : "paused",
      }}
    >
      {props.children}
    </Animated.View>
  );
}

export function ThreadStatusBadge(props: {
  status: SidebarStatus;
  appearance: SidebarStatusStyle;
  selected?: boolean;
  children?: ReactNode;
}) {
  const m = useMessages();
  const { status, appearance } = props;
  if (appearance.display === "hidden") return null;
  const [text, tint] = colors[status];
  const glyph = mobileStatusGlyph(status, appearance);
  // Android's Tabler marks occupy 20 of their 24 units, the alarm only 18.
  const scale = Platform.OS === "android" ? 24 / (glyph?.name === "alarm.fill" ? 18 : 20) : 1;
  const icon = glyph && (
    <SymbolView
      name={glyph.name}
      size={glyph.size * scale}
      tintColorClassName={props.selected ? selectedThreadRowColors.iconTintClassName : tint}
      type="monochrome"
      weight="semibold"
    />
  );
  return (
    <View className="flex-row items-center gap-1">
      {glyph && glyph.animation !== "none" ? (
        <Motion animation={glyph.animation}>{icon}</Motion>
      ) : (
        icon
      )}
      {showsStatusText(appearance.display) ? (
        <Text
          className={cn(
            "text-xs font-acvila-bold",
            props.selected ? selectedThreadRowColors.foregroundClassName : text,
          )}
        >
          {m(STATUS_LABELS[status])}
          {props.children}
        </Text>
      ) : null}
    </View>
  );
}
