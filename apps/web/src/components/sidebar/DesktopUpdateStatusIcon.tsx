import { CheckIcon, CircleArrowUpIcon, DownloadIcon, RotateCwIcon } from "@novnski/icons";
import type { AnimationEventHandler } from "react";

import { RefreshIcon } from "~/components/ui/refresh-icon";
import { cn } from "~/lib/utils";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";

const DOWNLOAD_PROGRESS_RADIUS = 16.5;
const DOWNLOAD_PROGRESS_CIRCUMFERENCE = 2 * Math.PI * DOWNLOAD_PROGRESS_RADIUS;

export type DesktopUpdateStatusIconState =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "installing"
  | "everything";

function normalizeDesktopUpdateDownloadPercent(percent: number | null): number {
  if (percent === null || !Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}

export function shouldShowDesktopUpdateCheckIcon({
  isAnimationLatched,
  isChecking,
  prefersReducedMotion,
}: {
  readonly isAnimationLatched: boolean;
  readonly isChecking: boolean;
  readonly prefersReducedMotion: boolean;
}): boolean {
  return isChecking || (isAnimationLatched && !prefersReducedMotion);
}

export function shouldContinueDesktopUpdateCheckAnimation({
  isChecking,
  prefersReducedMotion,
}: {
  readonly isChecking: boolean;
  readonly prefersReducedMotion: boolean;
}): boolean {
  return isChecking && !prefersReducedMotion;
}

function DownloadProgressRing({
  embedded,
  percent,
}: {
  readonly embedded: boolean;
  readonly percent: number | null;
}) {
  const normalizedPercent = normalizeDesktopUpdateDownloadPercent(percent);
  const isConnecting = percent === null || normalizedPercent <= 0;
  const isVerifying = normalizedPercent >= 100;
  const progressOffset = isConnecting
    ? DOWNLOAD_PROGRESS_CIRCUMFERENCE
    : DOWNLOAD_PROGRESS_CIRCUMFERENCE * (1 - normalizedPercent / 100);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute rounded-full transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none",
        embedded ? "inset-0.5" : "-inset-px",
      )}
    >
      <svg className="size-full -rotate-90" viewBox="0 0 36 36">
        <circle
          cx="18"
          cy="18"
          r={DOWNLOAD_PROGRESS_RADIUS}
          fill="none"
          className="stroke-current/15"
          strokeWidth="2"
        />
        <circle
          cx="18"
          cy="18"
          r={DOWNLOAD_PROGRESS_RADIUS}
          fill="none"
          strokeDasharray={DOWNLOAD_PROGRESS_CIRCUMFERENCE}
          strokeDashoffset={progressOffset}
          strokeLinecap="round"
          strokeWidth="2"
          className={cn(
            "transition-[stroke-dashoffset,opacity] duration-300 ease-out motion-reduce:transition-none",
            isConnecting
              ? "stroke-update opacity-0"
              : isVerifying
                ? "stroke-update/35 opacity-100 motion-reduce:stroke-update"
                : "stroke-update opacity-100",
          )}
        />
      </svg>
      {isConnecting || isVerifying ? (
        <svg
          key={isVerifying ? "verifying" : "connecting"}
          ref={observeVisibleAnimation}
          className={cn(
            "absolute inset-0 size-full transition-opacity duration-200 ease-out starting:opacity-0 motion-safe:visible-animate-spin motion-reduce:hidden",
            isVerifying && "delay-300",
          )}
          viewBox="0 0 36 36"
        >
          <circle
            cx="18"
            cy="18"
            r={DOWNLOAD_PROGRESS_RADIUS}
            fill="none"
            strokeDasharray={`${DOWNLOAD_PROGRESS_CIRCUMFERENCE * 0.28} ${DOWNLOAD_PROGRESS_CIRCUMFERENCE * 0.72}`}
            strokeLinecap="round"
            strokeWidth="2"
            transform="rotate(-90 18 18)"
            className="stroke-update"
          />
        </svg>
      ) : null}
    </span>
  );
}

export function DesktopUpdateStatusIcon({
  downloadPercent,
  embedded = false,
  isCheckAnimating,
  onCheckAnimationIteration,
  showActionDot: showActionDotProp = true,
  status,
}: {
  readonly downloadPercent?: number | null;
  readonly embedded?: boolean;
  readonly isCheckAnimating?: boolean;
  readonly onCheckAnimationIteration?: AnimationEventHandler<SVGSVGElement>;
  readonly showActionDot?: boolean;
  readonly status: DesktopUpdateStatusIconState;
}) {
  const isDownloading = status === "downloading";
  const showActionDot = showActionDotProp && (status === "available" || status === "everything");

  return (
    <span className="relative grid size-full place-items-center">
      {isDownloading ? (
        <DownloadProgressRing embedded={embedded} percent={downloadPercent ?? null} />
      ) : null}
      {status === "available" || isDownloading ? (
        <span
          key="download"
          className="relative grid size-4.5 place-items-center transition-[opacity,transform] duration-200 ease-out starting:scale-75 starting:opacity-0 motion-reduce:transition-none"
        >
          <DownloadIcon className="size-4.5" />
        </span>
      ) : status === "downloaded" || status === "installing" ? (
        <span
          key="install"
          className="relative grid size-4.5 place-items-center transition-[opacity,transform] duration-250 ease-out starting:scale-75 starting:-rotate-45 starting:opacity-0 motion-reduce:transition-none"
        >
          <RotateCwIcon
            ref={status === "installing" ? observeVisibleAnimation : undefined}
            className={cn(
              "size-4.5",
              status === "installing" && "motion-safe:visible-animate-spin",
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              "absolute -right-1 -bottom-1 grid size-3 place-items-center rounded-full bg-foreground text-background ring-2 ring-card transition-[opacity,transform] duration-200 ease-out starting:scale-0 starting:opacity-0 motion-reduce:transition-none",
              status === "installing" ? "scale-0 opacity-0" : "scale-100 opacity-100",
            )}
          >
            <CheckIcon className="size-2" />
          </span>
        </span>
      ) : status === "everything" ? (
        <span
          key="everything"
          className="relative grid size-4.5 place-items-center transition-[opacity,transform] duration-200 ease-out starting:scale-75 starting:opacity-0 motion-reduce:transition-none"
        >
          <CircleArrowUpIcon className="size-4.5" />
        </span>
      ) : (
        <span
          key="check"
          className="relative grid size-4.5 place-items-center transition-[opacity,transform] duration-200 ease-out starting:scale-75 starting:opacity-0 motion-reduce:transition-none"
        >
          <RefreshIcon
            className="size-4.5"
            refreshing={status === "checking" && isCheckAnimating === true}
            onAnimationIteration={onCheckAnimationIteration}
          />
        </span>
      )}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute right-0 top-0 size-2 rounded-full bg-update ring-2 ring-sidebar transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
          showActionDot ? "scale-100 opacity-100" : "scale-0 opacity-0",
        )}
      />
    </span>
  );
}
