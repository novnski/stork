import type {
  ClientSettings,
  SidebarStatusDisplay,
  SidebarStatusPlacement,
  SidebarStatusStyles,
  SidebarWorkingAnimation,
} from "@novnski/contracts/settings";
import { msg, type Msg } from "gt-i18n";
import type { ThreadListStatus } from "./state/threadStatus.ts";

export type SidebarStatus =
  | Exclude<ThreadListStatus, "ready">
  | "goal"
  | "done"
  | "woke"
  | "pending";
export type SidebarStatusStyle = SidebarStatusStyles[string];

export const STATUS_LABELS = {
  working: msg({ context: "thread status" })`Working`,
  done: msg({ context: "thread status, turn finished" })`Done`,
  failed: msg({ context: "thread status" })`Failed`,
  approval: msg({ context: "thread status, waiting for approval" })`Approval`,
  input: msg({ context: "thread status, waiting for user input" })`Input`,
  action: msg({
    context: "thread status, the agent waits until the user does something outside the thread",
  })`Needs you`,
  waiting: msg({ context: "thread status" })`Waiting`,
  goal: msg({ context: "thread status, working toward a goal" })`Goal`,
  preparing: msg({ context: "thread status, its workspace is being set up" })`Setting up`,
  limited: msg({ context: "thread status, usage limit reached" })`Limited`,
  request: msg({ context: "thread status, a guest request is waiting" })`Request`,
  woke: msg({ context: "thread came back from snooze" })`Woke`,
  pending: msg("Pending"),
  connecting: msg({ context: "connection status" })`Connecting`,
  reconnecting: msg({ context: "connection status" })`Reconnecting`,
  offline: msg({ context: "connection status" })`Offline`,
} satisfies Record<SidebarStatus, string | Msg>;

const BADGE_LABELS = {
  "icon-and-text": msg("Icon and text"),
  icon: msg("Icon only"),
  text: msg("Text only"),
  dot: msg("Dot"),
  hidden: msg("Hidden"),
} satisfies Record<SidebarStatusDisplay, string | Msg>;

const ANIMATION_LABELS = {
  none: msg("None"),
  spin: msg("Spin"),
  orbit: msg("Orbit"),
  dots: msg("Dots"),
  bars: msg("Bars"),
  pulse: msg("Pulse"),
} satisfies Record<SidebarWorkingAnimation, string | Msg>;

export function sidebarStatusKey(input: {
  status: ThreadListStatus;
  goal: boolean;
  unread: boolean;
  woke: boolean;
  pending?: boolean;
}): SidebarStatus | null {
  if (input.pending) return "pending";
  if (input.status === "ready") return input.woke ? "woke" : input.unread ? "done" : null;
  if (input.status === "working" && input.goal) return "goal";
  return input.status;
}

type StatusPreferences = Partial<
  Pick<
    ClientSettings,
    | "sidebarStatusPlacement"
    | "sidebarStatusStyles"
    | "sidebarStatusDisplay"
    | "sidebarDoneStyle"
    | "sidebarWorkingAnimation"
  >
>;

export function sidebarStatusStyle(
  key: SidebarStatus | null,
  settings: StatusPreferences,
): SidebarStatusStyle {
  const saved = key && settings.sidebarStatusStyles?.[key];
  if (saved) return saved;
  // Preserve the previous device-wide choices until the user customizes this status.
  let display = settings.sidebarStatusDisplay ?? "icon-and-text";
  if (key === "pending") display = "text";
  if (
    key === "done" &&
    display !== "hidden" &&
    settings.sidebarDoneStyle &&
    settings.sidebarDoneStyle !== "badge"
  ) {
    display = settings.sidebarDoneStyle;
  }
  const busy = key === "working" || key === "preparing" || key === "goal";
  return { display, animation: busy ? (settings.sidebarWorkingAnimation ?? "none") : "none" };
}

/** How a chat row shows a status: its own mark, or the badge the user styled for it. */
export type ChatRowMark = "typing" | "question" | "unread" | "badge";

export function chatRowMark(
  key: SidebarStatus | null,
  settings: StatusPreferences,
): ChatRowMark | null {
  if (key === null) return null;
  const { display, animation } = sidebarStatusStyle(key, settings);
  const restyled =
    settings.sidebarStatusStyles?.[key] !== undefined ||
    settings.sidebarStatusPlacement === "icon" ||
    display !== "icon-and-text" ||
    animation !== "none";
  if (restyled) return "badge";
  switch (key) {
    case "working":
    case "goal":
    case "preparing":
      return "typing";
    case "input":
    case "approval":
    case "request":
    case "action":
      return "question";
    case "done":
      return "unread";
    default:
      return "badge";
  }
}

export function showStatusOnIcon(
  placement: SidebarStatusPlacement | undefined,
  display: SidebarStatusDisplay,
) {
  return placement === "icon" && display !== "hidden" && display !== "text";
}

export function showsStatusText(display: SidebarStatusDisplay) {
  return display === "icon-and-text" || display === "text";
}

function showsStatusIcon(display: SidebarStatusDisplay) {
  return display === "icon-and-text" || display === "icon";
}

function control<T extends string>(
  title: string | Msg,
  labels: Record<T, string | Msg>,
  value: T,
  onChange: (choice: T) => void,
) {
  const choices = Object.entries<string | Msg>(labels).map(([id, label]) => ({ id, label }));
  return {
    title,
    choices,
    value,
    label: labels[value],
    select(id: string) {
      if (Object.hasOwn(labels, id)) onChange(id as T);
    },
  };
}

export function sidebarStatusControls(
  key: SidebarStatus,
  settings: StatusPreferences,
  selectStatus: (key: SidebarStatus) => void,
  save: (styles: SidebarStatusStyles) => void,
  setPlacement: (placement: SidebarStatusPlacement) => void,
) {
  const style = sidebarStatusStyle(key, settings);
  const update = (patch: Partial<SidebarStatusStyle>) =>
    save({ ...settings.sidebarStatusStyles, [key]: { ...style, ...patch } });
  return [
    control(
      msg("Status position"),
      { right: msg("On the right"), icon: msg("On the icon") },
      settings.sidebarStatusPlacement ?? "right",
      setPlacement,
    ),
    control(msg("Status"), STATUS_LABELS, key, selectStatus),
    control(msg("Badge style"), BADGE_LABELS, style.display, (display) => update({ display })),
    ...(showsStatusIcon(style.display)
      ? [
          control(msg("Animation"), ANIMATION_LABELS, style.animation, (animation) =>
            update({ animation }),
          ),
        ]
      : []),
  ];
}

export const MOBILE_STATUS_SYMBOLS = {
  working: "circle.dashed",
  goal: "circle.dashed",
  preparing: "circle.dashed",
  waiting: "circle.dashed.inset.filled",
  approval: "exclamationmark.shield.fill",
  input: "questionmark.circle.fill",
  action: "person.crop.circle.badge.exclamationmark.fill",
  request: "person.fill",
  limited: "exclamationmark.circle.fill",
  failed: "exclamationmark.circle.fill",
  done: "checkmark.circle.fill",
  woke: "alarm.fill",
  pending: "clock",
  connecting: "wifi.slash",
  reconnecting: "wifi.slash",
  offline: "wifi.slash",
} as const satisfies Record<SidebarStatus, string>;

const MOTION_SYMBOLS = {
  spin: "circle.dashed",
  orbit: "circle.fill",
  dots: "ellipsis",
  bars: "chart.bar",
  pulse: "circle.fill",
} as const;

export function mobileStatusGlyph(key: SidebarStatus, style: SidebarStatusStyle) {
  if (style.display === "dot") return { name: "circle.fill", size: 8, animation: "none" } as const;
  if (!showsStatusIcon(style.display)) return null;
  const { animation } = style;
  const name = animation === "none" ? MOBILE_STATUS_SYMBOLS[key] : MOTION_SYMBOLS[animation];
  const size = animation === "orbit" ? 5 : animation === "pulse" ? 10 : 13;
  return { name, size, animation };
}
