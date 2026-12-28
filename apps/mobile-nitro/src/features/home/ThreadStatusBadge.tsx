import {
  mobileStatusGlyph,
  showsStatusText,
  STATUS_LABELS,
  type SidebarStatus,
  type SidebarStatusStyle,
} from "@novnski/client-runtime/sidebar-status";
import { useEffect, useRef, type ReactNode } from "react";
import { AnimationCurve, Text, View, type ViewRef } from "nitro-ui-renderer";
import { useMessages } from "../../i18n/messages.ts";
import { useAppForeground, useIsFocused } from "../../lib/screenState.ts";
import { Icon } from "../../ui/Icon.tsx";
import type { Theme } from "../../ui/theme.ts";

const colors = {
  working: "working",
  goal: "working",
  preparing: "working",
  woke: "working",
  approval: "warningForeground",
  limited: "warningForeground",
  failed: "danger",
  input: "input",
  action: "input",
  request: "request",
  done: "done",
  connecting: "muted",
  reconnecting: "muted",
  offline: "muted",
  pending: "muted",
  waiting: "muted",
} as const;

export function statusColor(key: SidebarStatus, theme: Theme) {
  return theme[colors[key]];
}

function Motion(props: { animation: SidebarStatusStyle["animation"]; children: ReactNode }) {
  const ref = useRef<ViewRef | null>(null);
  const active = useAppForeground();
  const focused = useIsFocused();
  const { animation } = props;
  useEffect(() => {
    const view = ref.current;
    if (!active || !focused || !view) return;
    // UIKit interpolates along the shortest arc, so turn in thirds.
    const rotate = animation === "orbit" || animation === "spin";
    const duration = rotate ? 450 : 680;
    let step = 0;
    const advance = () => {
      step++;
      return view.animate(
        duration / 1000,
        rotate ? AnimationCurve.Linear : AnimationCurve.EaseInOut,
        () => {
          if (rotate) view.setRotation(step * 120);
          else {
            const small = step % 2 === 1;
            view.opacity = small ? 0.45 : 1;
            view.setScale(1, small ? (animation === "bars" ? 0.35 : 0.8) : 1, 1);
          }
        },
      );
    };
    let animator = advance();
    const timer = setInterval(() => {
      animator = advance();
    }, duration);
    return () => {
      clearInterval(timer);
      animator.stopAnimation(true);
      view.setRotation(0);
      view.setScale(1, 1, 1);
      view.opacity = 1;
    };
  }, [animation, active, focused]);
  return (
    <View
      ref={ref}
      layout={{
        width: 14,
        height: 14,
        alignItems: "center",
        justifyContent: animation === "orbit" ? "flex-start" : "center",
      }}
    >
      {props.children}
    </View>
  );
}

export function ThreadStatusBadge(props: {
  status: SidebarStatus;
  appearance: SidebarStatusStyle;
  color: string;
  opacity?: number;
  children?: ReactNode;
}) {
  const m = useMessages();
  const { status, appearance, color, opacity = 1 } = props;
  if (appearance.display === "hidden") return null;
  const glyph = mobileStatusGlyph(status, appearance);
  const icon = glyph && <Icon name={glyph.name} size={glyph.size} color={color} />;
  return (
    <View layout={{ flexDirection: "row", alignItems: "center", gap: 4 }} style={{ opacity }}>
      {glyph && glyph.animation !== "none" ? (
        <Motion animation={glyph.animation}>{icon}</Motion>
      ) : (
        icon
      )}
      {showsStatusText(appearance.display) ? (
        <>
          <Text fontSize={13} fontWeight="bold" color={color}>
            {m(STATUS_LABELS[status])}
          </Text>
          {props.children}
        </>
      ) : null}
    </View>
  );
}
