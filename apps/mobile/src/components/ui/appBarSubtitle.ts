/** How a bar draws its subtitle; without one it keeps the platform's own style. */
export type AppBarSubtitleTone = "accent" | "warning" | "danger" | "muted";

export const SUBTITLE_TONE_COLORS = {
  accent: "--color-primary-text",
  warning: "--color-warning-foreground",
  danger: "--color-danger-foreground",
  muted: "--color-foreground-muted",
} as const satisfies Record<AppBarSubtitleTone, `--color-${string}`>;
