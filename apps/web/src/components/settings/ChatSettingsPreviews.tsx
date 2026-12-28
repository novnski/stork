import type { ToolCallVisibility } from "@novnski/contracts/settings";
import { T, useGT } from "gt-react";
import {
  ActivityIcon,
  AlertTriangleIcon,
  BrainIcon,
  FilePenLineIcon,
  FileTextIcon,
  TerminalIcon,
} from "@novnski/icons";

export function ToolCallVisibilityPreview(props: { readonly visibility: ToolCallVisibility }) {
  const gt = useGT();
  const { visibility } = props;
  const isChatMode = visibility === "chat";
  const showReasoning = visibility !== "zen" && !isChatMode;
  const showSuccessfulTools = visibility === "showAll";
  const showFailedTools = visibility === "showAll" || visibility === "hideSuccessful";

  return (
    <div
      aria-label={gt`Tool calls visibility preview`}
      className="mt-2 mb-2 space-y-1.5 rounded-xl border border-border/75 bg-background/70 p-3 text-xs"
    >
      {showReasoning ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <BrainIcon className="size-3.5 shrink-0" aria-hidden />
          <span>
            <T>Thought for 4s</T>
          </span>
        </div>
      ) : null}

      {showSuccessfulTools ? (
        <>
          <div className="flex items-center gap-2 text-muted-foreground">
            <FileTextIcon className="size-3.5 shrink-0" aria-hidden />
            <span>
              <T>Read src/theme.ts</T>
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <FilePenLineIcon className="size-3.5 shrink-0" aria-hidden />
            <span>
              <T>Edited ChatHeader.tsx</T>
            </span>
          </div>
        </>
      ) : null}

      {showFailedTools ? (
        <div className="flex items-center gap-2 text-foreground">
          <TerminalIcon className="size-3.5 shrink-0 text-destructive" aria-hidden />
          <span>
            <T>Run tests</T>
          </span>
          <span className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-2xs font-medium text-destructive">
            <T>Failed</T>
          </span>
        </div>
      ) : null}

      <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-foreground">
        <AlertTriangleIcon className="size-3.5 shrink-0 text-warning" aria-hidden />
        <span className="font-medium">
          <T>Approval needed</T>
        </span>
      </div>

      <p
        className={
          isChatMode
            ? "w-fit rounded-2xl border border-border/75 bg-card px-3 py-2 text-chrome text-foreground"
            : "pt-0.5 text-xs text-foreground"
        }
      >
        <T>Updated the header spacing and verified contrast.</T>
      </p>

      {isChatMode ? (
        <div className="flex items-center gap-2 pt-0.5 text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-foreground">
            <ActivityIcon className="size-3.5 shrink-0" aria-hidden />
            <T>Activity</T>
          </span>
          <span className="me-2">
            <T>Library</T>
          </span>
          <span>
            <T>Details</T>
          </span>
          <span>
            <T>Running tests…</T>
          </span>
        </div>
      ) : null}
    </div>
  );
}
