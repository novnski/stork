import {
  COMMAND_PALETTE_SCOPE_LABELS,
  COMMAND_PALETTE_SCOPES,
  type CommandPaletteScope,
} from "@novnski/client-runtime/state/command-palette";
import { useGT, useMessages } from "gt-react";

import { cn } from "~/lib/utils";
import { Kbd } from "./ui/kbd";

export function CommandPaletteScopeBar(props: {
  readonly scope: CommandPaletteScope;
  readonly priorityChatCount: number;
  readonly onSelectScope: (scope: CommandPaletteScope) => void;
}) {
  const gt = useGT();
  const m = useMessages();

  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/75 px-3 pt-1 pb-2">
      <div
        role="group"
        aria-label={gt`Filter palette`}
        className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
      >
        {COMMAND_PALETTE_SCOPES.map((scope) => {
          const isActive = props.scope === scope;
          const showPriorityBadge = scope === "chats" && props.priorityChatCount > 0;
          return (
            <button
              key={scope}
              type="button"
              aria-pressed={isActive}
              aria-label={
                showPriorityBadge
                  ? gt`Chats, ${{ count: props.priorityChatCount }} needing attention`
                  : undefined
              }
              data-palette-scope={scope}
              onMouseDown={(event) => {
                // Keep keyboard focus in the search input so typing works right after picking a tab.
                event.preventDefault();
              }}
              onClick={() => props.onSelectScope(scope)}
              className={cn(
                "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.05] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                isActive && "border-border/85 bg-foreground/[0.075] text-foreground",
              )}
            >
              <span>{m(COMMAND_PALETTE_SCOPE_LABELS[scope])}</span>
              {showPriorityBadge ? (
                <span
                  aria-hidden
                  className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-warning-surface px-1 text-2xs font-semibold text-warning-foreground tabular-nums"
                >
                  {props.priorityChatCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <Kbd aria-hidden className="max-sm:hidden">
        Tab
      </Kbd>
    </div>
  );
}
