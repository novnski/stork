import {
  resolveInterfaceStylePreset,
  type InterfaceStylePreset,
} from "@novnski/contracts/settings";
import { msg, T, useGT, useMessages, type Msg } from "gt-react";
import { ArrowUpIcon, GitBranchIcon } from "@novnski/icons";

import { cn } from "~/lib/utils";
import { useScopedSettings } from "./useScopedSettings";

const PRESET_BADGE_LABELS: Record<InterfaceStylePreset, string | Msg> = {
  modern: msg({ context: "interface style preset badge" })`Modern`,
  classic: msg({ context: "interface style preset badge" })`Classic`,
  custom: msg({ context: "interface style preset badge" })`Custom`,
};

export function WorkspaceLayoutPreview() {
  const gt = useGT();
  const m = useMessages();
  const settings = useScopedSettings();
  const preset = resolveInterfaceStylePreset(settings);

  const chatWidthClass =
    settings.chatWidth === "full" ? "w-full" : settings.chatWidth === "wide" ? "w-4/5" : "w-3/5";
  const htmlPreviewWidthClass =
    settings.htmlPreviewWidth === "full"
      ? "w-full"
      : settings.htmlPreviewWidth === "wide"
        ? "w-4/5"
        : chatWidthClass;

  const isCurvedSeam = settings.sidebarSeamStyle === "curved";
  const isCompactTitlebar = settings.titlebarStyle === "compact";
  const isFloatingRightPanel = settings.rightPanelStyle === "card";
  const isBalancedComposer = settings.composerStyle === "balanced";

  return (
    <div
      className="sticky top-0 z-10 rounded-t-xl border-b border-border/60 bg-card/95 px-3 py-3 backdrop-blur-md sm:px-4"
      data-workspace-layout-preview
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          <T>Live preview</T>
        </span>
        <span className="rounded-full border border-border/75 bg-muted/60 px-2 py-0.5 text-2xs font-medium text-foreground">
          {m(PRESET_BADGE_LABELS[preset])}
        </span>
      </div>

      <div
        aria-label={gt`Workspace layout preview`}
        className={cn(
          "flex h-44 w-full overflow-hidden rounded-xl border border-border/75 bg-sidebar",
          settings.darkSurfaceStyle === "black" && "in-[html]:bg-background",
        )}
      >
        <div className="flex w-20 shrink-0 flex-col gap-1.5 p-2 sm:w-24">
          <div className="h-4 w-full rounded-md border border-border/60 bg-background/50" />
          <div className="mt-1 flex flex-col gap-1">
            <span className="h-2 w-10 rounded-full bg-muted-foreground/25" />
            <span className="h-4 w-full rounded-md bg-accent/80" />
            <span className="h-3.5 w-full rounded-md bg-foreground/5" />
            <span className="h-3.5 w-4/5 rounded-md bg-foreground/5" />
          </div>
          <div className="mt-auto flex items-center gap-1.5 pt-1">
            <span className="size-2 rounded-full bg-muted-foreground/30" />
            <span className="size-2 rounded-full bg-muted-foreground/30" />
            <span className="size-2 rounded-full bg-muted-foreground/30" />
          </div>
        </div>

        <div
          className={cn(
            "relative flex min-w-0 flex-1 overflow-hidden border-l border-border/75 bg-background transition-[border-radius] duration-200 motion-reduce:transition-none",
            isCurvedSeam && "rounded-tl-xl rounded-bl-xl",
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <div
              className={cn(
                "flex shrink-0 items-center gap-1.5 px-2.5 transition-[height,border-color] duration-200 motion-reduce:transition-none",
                isCompactTitlebar
                  ? "h-6 border-b border-transparent"
                  : "h-8 border-b border-border/70",
              )}
            >
              {isCompactTitlebar ? null : (
                <span className="size-2.5 shrink-0 rounded-sm bg-primary/25" aria-hidden />
              )}
              <span className="truncate text-2xs font-medium text-foreground/85">
                <T>server / Polish layout</T>
              </span>
            </div>

            <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5 px-2.5 pt-1 pb-2">
              <div className="flex flex-col gap-1.5">
                <div
                  className={cn(
                    "mx-auto flex flex-col gap-1 transition-[width] duration-200 motion-reduce:transition-none",
                    chatWidthClass,
                  )}
                >
                  <div className="self-end rounded-full bg-message px-2 py-0.5 text-2xs text-message-foreground ring-1 ring-inset ring-black/6 dark:ring-white/10">
                    <T>Check spacing</T>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="h-1.5 w-4/5 rounded-full bg-muted-foreground/25" />
                    <span className="h-1.5 w-3/5 rounded-full bg-muted-foreground/20" />
                  </div>
                </div>

                <div
                  className={cn(
                    "mx-auto flex h-10 items-end gap-1 rounded-md border border-border/75 bg-card/80 px-2 pb-1.5 pt-2 transition-[width] duration-200 motion-reduce:transition-none",
                    htmlPreviewWidthClass,
                  )}
                >
                  <span className="h-3 flex-1 rounded-xs bg-primary/35" />
                  <span className="h-6 flex-1 rounded-xs bg-primary/55" />
                  <span className="h-4 flex-1 rounded-xs bg-primary/40" />
                  <span className="h-5 flex-1 rounded-xs bg-primary/70" />
                </div>
              </div>

              <div
                className={cn(
                  "mx-auto flex flex-col gap-1 transition-[width] duration-200 motion-reduce:transition-none",
                  chatWidthClass,
                )}
              >
                <div
                  className={cn(
                    "flex w-full border border-border/80 bg-card/85 px-2 transition-[height,border-radius] duration-200 motion-reduce:transition-none",
                    isBalancedComposer
                      ? "h-6 items-center justify-between rounded-xl"
                      : "h-9 flex-col justify-between rounded-lg py-1",
                  )}
                >
                  {isBalancedComposer ? (
                    <>
                      <span className="h-1.5 w-16 rounded-full bg-muted-foreground/25" />
                      <span className="flex size-3.5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <ArrowUpIcon className="size-2.5" aria-hidden />
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="h-1.5 w-20 rounded-full bg-muted-foreground/25" />
                      <div className="flex items-center justify-between">
                        <span className="h-1.5 w-10 rounded-full bg-muted-foreground/20" />
                        <span className="flex size-3.5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <ArrowUpIcon className="size-2.5" aria-hidden />
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {settings.persistComposerContextStrip ? (
                  <div className="flex items-center gap-1 px-1 text-2xs text-muted-foreground">
                    <GitBranchIcon className="size-2.5 shrink-0" aria-hidden />
                    <span className="truncate">
                      <T>main · Local</T>
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div
            className={cn(
              "hidden shrink-0 transition-all duration-200 motion-reduce:transition-none sm:flex sm:flex-col",
              isFloatingRightPanel
                ? "w-24 bg-transparent p-1.5"
                : "w-24 border-l border-border/75 bg-background",
            )}
          >
            <div
              className={cn(
                "flex flex-1 flex-col gap-1.5 p-2",
                isFloatingRightPanel &&
                  "rounded-lg border border-border bg-card shadow-xs dark:shadow-details-card-dark in-[html[data-dark-surface=black]]:dark:shadow-none",
              )}
            >
              <span className="text-2xs font-medium text-muted-foreground">
                <T>Overview</T>
              </span>
              <span className="h-1.5 w-full rounded-full bg-muted-foreground/25" />
              <span className="h-1.5 w-4/5 rounded-full bg-muted-foreground/20" />
              <span className="mt-1 h-1.5 w-3/4 rounded-full bg-muted-foreground/20" />
              <span className="h-1.5 w-2/3 rounded-full bg-muted-foreground/15" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
