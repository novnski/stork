import type { ReactNode } from "react";
import { useGT, useMessages } from "gt-react";
import { CircleDashedIcon, CircleDotDashedIcon, ClockIcon, UnplugIcon } from "@novnski/icons";
import type { SidebarWorkingAnimation } from "@novnski/contracts/settings";
import {
  STATUS_LABELS,
  sidebarStatusStyle,
  type SidebarStatus,
  type SidebarStatusStyle,
} from "@novnski/client-runtime/sidebar-status";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "~/lib/utils";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";
import {
  AlarmClockFilledIcon,
  CircleAlertFilledIcon,
  CircleCheckFilledIcon,
  CircleHelpFilledIcon,
  ShieldAlertFilledIcon,
  UserAlertFilledIcon,
  UserFilledIcon,
} from "../Icons";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const STATUS_ICONS = {
  working: CircleDashedIcon,
  preparing: CircleDashedIcon,
  goal: CircleDashedIcon,
  connecting: UnplugIcon,
  reconnecting: UnplugIcon,
  offline: UnplugIcon,
  pending: ClockIcon,
  waiting: CircleDotDashedIcon,
  input: CircleHelpFilledIcon,
  action: UserAlertFilledIcon,
  request: UserFilledIcon,
  approval: ShieldAlertFilledIcon,
  failed: CircleAlertFilledIcon,
  limited: CircleAlertFilledIcon,
  done: CircleCheckFilledIcon,
  woke: AlarmClockFilledIcon,
} as const;

const STATUS_COLORS: Record<SidebarStatus, string> = {
  working: "text-info-foreground",
  preparing: "text-info-foreground",
  goal: "text-info-foreground",
  connecting: "text-muted-foreground",
  reconnecting: "text-muted-foreground",
  offline: "text-muted-foreground",
  pending: "text-secondary-label",
  waiting: "text-muted-foreground",
  input: "text-indigo-600 dark:text-indigo-300",
  action: "text-indigo-600 dark:text-indigo-300",
  request: "text-guest-foreground",
  approval: "text-warning-foreground",
  limited: "text-warning-foreground",
  failed: "text-error-foreground",
  done: "text-success-foreground",
  woke: "text-info-foreground",
};

function SidebarWorkingGlyph(props: { readonly animation: SidebarWorkingAnimation }) {
  const { animation } = props;
  const ref = observeVisibleAnimation;
  if (animation === "orbit") {
    return (
      <span
        ref={ref}
        aria-hidden
        className="relative inline-flex size-3.5 shrink-0 -translate-y-[0.5px] items-center justify-center"
      >
        <span className="absolute inset-[1px] rounded-full border border-current/25" />
        <span className="absolute inset-0 visible-animate-working-orbit motion-reduce:animate-none">
          <span className="absolute top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-current" />
        </span>
      </span>
    );
  }
  if (animation === "dots") {
    return (
      <span
        ref={ref}
        aria-hidden
        className="inline-flex h-3.5 shrink-0 -translate-y-[0.5px] items-center gap-0.5"
      >
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            style={{
              animationDelay: `${index * 160}ms`,
            }}
            className="size-[3px] rounded-full bg-current visible-animate-working-dot motion-reduce:animate-none"
          />
        ))}
      </span>
    );
  }
  if (animation === "bars") {
    return (
      <span
        ref={ref}
        aria-hidden
        className="inline-flex h-3 shrink-0 -translate-y-[0.5px] items-end gap-0.5"
      >
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            style={{
              animationDelay: `${index * 140}ms`,
            }}
            className="h-3 w-[2px] origin-bottom rounded-full bg-current visible-animate-working-bar motion-reduce:animate-none"
          />
        ))}
      </span>
    );
  }
  if (animation === "pulse") {
    return (
      <span
        ref={ref}
        aria-hidden
        className="inline-flex size-3.5 shrink-0 -translate-y-[0.5px] items-center justify-center"
      >
        <span className="size-2.5 rounded-full bg-current visible-animate-working-pulse motion-reduce:animate-none" />
      </span>
    );
  }
  return (
    <svg
      ref={ref}
      viewBox="0 0 16 16"
      aria-hidden
      className="size-3.5 shrink-0 -translate-y-[0.5px] visible-animate-working-spin motion-reduce:animate-none"
    >
      <circle
        cx="8"
        cy="8"
        r="5.75"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="1.9"
      />
      <path
        d="M8 2.25a5.75 5.75 0 0 1 5.75 5.75"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.9"
      />
    </svg>
  );
}

export function useSidebarStatusStyle(status: SidebarStatus | null) {
  return useClientSettings((settings) => sidebarStatusStyle(status, settings));
}

export function SidebarStatusBadge(props: {
  status: SidebarStatus;
  appearance: SidebarStatusStyle;
  compact?: boolean | undefined;
  duration?: ReactNode;
  fallbackTime?: ReactNode;
}) {
  const gt = useGT();
  const m = useMessages();
  const {
    status,
    appearance: { display, animation },
    fallbackTime,
  } = props;
  if (display === "hidden") return fallbackTime ?? null;
  const label = m(STATUS_LABELS[status]);
  const Icon = STATUS_ICONS[status];
  const glyph =
    animation !== "none" && display !== "dot" ? (
      <SidebarWorkingGlyph animation={animation} />
    ) : display === "dot" ? (
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
    ) : (
      <Icon aria-hidden className="size-3.5 shrink-0 -translate-y-[0.5px]" />
    );
  const iconOnly = display === "icon" || display === "dot" || (props.compact && display !== "text");
  const content = (
    <>
      {display !== "text" ? glyph : null}
      {iconOnly ? (
        display === "dot" && fallbackTime ? (
          <span className="text-secondary-label font-normal">{fallbackTime}</span>
        ) : null
      ) : (
        <>
          {label}
          {props.duration}
        </>
      )}
    </>
  );
  const className = cn(
    "inline-flex items-center gap-1 font-medium",
    STATUS_COLORS[status],
    (display === "text" || display === "dot") && "text-xs",
  );
  return iconOnly || status === "pending" ? (
    <SharedTooltipTrigger
      side="top"
      label={
        status === "pending" ? (
          gt`Waiting to sync with its environment`
        ) : (
          <>
            {label}
            {props.duration}
          </>
        )
      }
      render={<span className={className} aria-label={label} role="img" />}
    >
      {content}
    </SharedTooltipTrigger>
  ) : (
    <span className={className}>{content}</span>
  );
}
