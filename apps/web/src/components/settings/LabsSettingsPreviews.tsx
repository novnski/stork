import { T, useGT } from "gt-react";
import { FolderIcon, GitBranchIcon, LayersIcon } from "@novnski/icons";

import { cn } from "~/lib/utils";

export function SidebarFeedModePreview(props: {
  readonly cardFeed: boolean;
  readonly multiline: boolean;
}) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Sidebar layout mode preview`}
      className="mt-2 mb-2 rounded-xl border border-border/75 bg-background/70 p-3"
    >
      {props.cardFeed ? (
        <div className="mx-auto flex w-64 max-w-full flex-col gap-1.5">
          <div className="rounded-lg border border-border/75 bg-sidebar px-2.5 py-2">
            <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
              <span>
                <T>acvila</T>
              </span>
              <span>
                <T>2m</T>
              </span>
            </div>
            <div className="truncate text-xs font-medium text-foreground">
              <T>Refine live settings previews</T>
            </div>
          </div>
          <div className="rounded-lg border border-border/75 bg-sidebar px-2.5 py-2">
            <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
              <span>
                <T>website</T>
              </span>
              <span>
                <T>18m</T>
              </span>
            </div>
            <div className="truncate text-xs font-medium text-foreground">
              <T>Update landing page screenshots</T>
            </div>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-64 max-w-full space-y-1 rounded-lg border border-border/75 bg-sidebar p-2">
          <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-muted-foreground">
            <FolderIcon className="size-3.5 shrink-0" aria-hidden />
            <span>
              <T>workspace</T>
            </span>
          </div>
          <div className="rounded-md bg-accent/70 px-2 py-1.5 ps-5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-foreground">
              <span className="truncate">
                <T>Refine live settings previews</T>
              </span>
              <span className="shrink-0 text-2xs text-muted-foreground">
                <T>2m</T>
              </span>
            </div>
            {props.multiline ? (
              <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
                <GitBranchIcon className="size-2.5 shrink-0" aria-hidden />
                <span>
                  <T>feat/previews</T>
                </span>
              </div>
            ) : null}
          </div>
          <div className="px-2 py-1.5 ps-5">
            <div className="flex items-center justify-between gap-2 text-xs text-foreground/85">
              <span className="truncate">
                <T>Fix scroll pill hover reveal</T>
              </span>
              <span className="shrink-0 text-2xs text-muted-foreground">
                <T>1h</T>
              </span>
            </div>
            {props.multiline ? (
              <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
                <GitBranchIcon className="size-2.5 shrink-0" aria-hidden />
                <span>
                  <T>main</T>
                </span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export function ThreadGroupTintPreview(props: { readonly tinted: boolean }) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Thread group tint preview`}
      className="mt-2 mb-2 rounded-xl border border-border/75 bg-background/70 p-3"
    >
      <div
        className={cn(
          "mx-auto w-64 max-w-full space-y-1 rounded-lg border p-2 transition-colors duration-200 motion-reduce:transition-none",
          props.tinted ? "border-primary/25 bg-primary/10" : "border-border/75 bg-sidebar",
        )}
      >
        <div className="flex items-center gap-1.5 px-1 text-xs font-medium text-foreground">
          <LayersIcon
            className={cn(
              "size-3.5 shrink-0",
              props.tinted ? "text-primary" : "text-muted-foreground",
            )}
            aria-hidden
          />
          <span>
            <T>Release v2</T>
          </span>
        </div>
        <div className="rounded-md px-2 py-1 ps-5 text-xs text-foreground/90">
          <T>Verify macOS packaging</T>
        </div>
        <div className="rounded-md px-2 py-1 ps-5 text-xs text-foreground/75">
          <T>Publish release notes</T>
        </div>
      </div>
    </div>
  );
}

const BROADCAST_SAMPLE = "alice@example.com · 192.0.2.42 · $48.50";

export function BroadcastModePreview() {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Broadcast mode preview`}
      className="mt-2 mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-border/75 bg-background/70 px-3 py-2 text-xs text-foreground"
    >
      <span className="text-muted-foreground">
        <T>Sample:</T>
      </span>
      <span className="font-mono">{BROADCAST_SAMPLE}</span>
    </div>
  );
}
