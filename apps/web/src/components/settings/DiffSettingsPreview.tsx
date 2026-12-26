import type { DiffColorScheme, DiffLayout } from "@novnski/contracts/settings";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon } from "@novnski/icons";
import { useState } from "react";

const DIFF_LINES = {
  header: "  export function formatUser(user: User) {",
  wsRemoved: "-   const name = user.name.trim();",
  wsAdded: "+  const name = user.name.trim();",
  removed: "-  return name.toUpperCase();",
  added: "+  return `${name} <${user.email}>`;",
  comment: "+  // verified formatting",
  footer: "  }",
  splitHeader: "export function formatUser(user) {",
  splitWsRemoved: "  const name = user.name.trim();",
  splitWsAdded: " const name = user.name.trim();",
  splitRemoved: "  return name.toUpperCase();",
  splitAdded: "  return `${name} <${user.email}>`;",
  splitComment: "  // verified formatting",
  splitFooter: "}",
} as const;

export function DiffSettingsPreview(props: {
  readonly layout: DiffLayout;
  readonly ignoreWhitespace: boolean;
  readonly collapsed: boolean;
  readonly colorScheme: typeof DiffColorScheme.Type;
}) {
  const gt = useGT();
  const [peek, setPeek] = useState<{
    readonly base: boolean;
    readonly collapsed: boolean;
  } | null>(null);
  const effectiveCollapsed =
    peek !== null && peek.base === props.collapsed ? peek.collapsed : props.collapsed;
  const additions = props.ignoreWhitespace ? "+2" : "+3";
  const deletions = props.ignoreWhitespace ? "-1" : "-2";
  const Chevron = effectiveCollapsed ? ChevronRightIcon : ChevronDownIcon;

  return (
    <div className="px-3 pt-3 pb-1 sm:px-4">
      <div
        aria-label={gt`Diff viewer preview`}
        className="overflow-hidden rounded-xl border border-border/75 bg-background font-mono text-xs"
        data-diff-color-scheme={props.colorScheme}
      >
        <button
          type="button"
          aria-expanded={!effectiveCollapsed}
          onClick={() => setPeek({ base: props.collapsed, collapsed: !effectiveCollapsed })}
          className="flex w-full cursor-pointer items-center justify-between gap-2 bg-card/70 px-3 py-2 outline-none transition-colors hover:bg-card focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="flex min-w-0 items-center gap-1.5 font-sans text-xs font-medium text-foreground">
            <Chevron className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate font-mono">
              <T>src/formatUser.ts</T>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
            <span className="text-diff-addition-foreground">{additions}</span>
            <span className="text-diff-deletion-foreground">{deletions}</span>
          </span>
        </button>

        {effectiveCollapsed ? null : props.layout === "stacked" ? (
          <div className="divide-y divide-border/40 border-t border-border/60">
            <div className="px-3 py-1 text-muted-foreground">{DIFF_LINES.header}</div>
            {props.ignoreWhitespace ? null : (
              <>
                <div className="bg-diff-deletion/15 px-3 py-1 text-diff-deletion-foreground">
                  {DIFF_LINES.wsRemoved}
                </div>
                <div className="bg-diff-addition/15 px-3 py-1 text-diff-addition-foreground">
                  {DIFF_LINES.wsAdded}
                </div>
              </>
            )}
            <div className="bg-diff-deletion/15 px-3 py-1 text-diff-deletion-foreground">
              {DIFF_LINES.removed}
            </div>
            <div className="bg-diff-addition/15 px-3 py-1 text-diff-addition-foreground">
              {DIFF_LINES.added}
            </div>
            <div className="bg-diff-addition/15 px-3 py-1 text-diff-addition-foreground">
              {DIFF_LINES.comment}
            </div>
            <div className="px-3 py-1 text-muted-foreground">{DIFF_LINES.footer}</div>
          </div>
        ) : (
          <div className="grid grid-cols-2 divide-x divide-border/60 border-t border-border/60">
            <div className="min-w-0 divide-y divide-border/40">
              <div className="truncate px-2.5 py-1 text-muted-foreground">
                {DIFF_LINES.splitHeader}
              </div>
              {props.ignoreWhitespace ? null : (
                <div className="truncate bg-diff-deletion/15 px-2.5 py-1 text-diff-deletion-foreground">
                  {DIFF_LINES.splitWsRemoved}
                </div>
              )}
              <div className="truncate bg-diff-deletion/15 px-2.5 py-1 text-diff-deletion-foreground">
                {DIFF_LINES.splitRemoved}
              </div>
              <div className="truncate px-2.5 py-1 text-muted-foreground/40"> </div>
              <div className="truncate px-2.5 py-1 text-muted-foreground">
                {DIFF_LINES.splitFooter}
              </div>
            </div>
            <div className="min-w-0 divide-y divide-border/40">
              <div className="truncate px-2.5 py-1 text-muted-foreground">
                {DIFF_LINES.splitHeader}
              </div>
              {props.ignoreWhitespace ? null : (
                <div className="truncate bg-diff-addition/15 px-2.5 py-1 text-diff-addition-foreground">
                  {DIFF_LINES.splitWsAdded}
                </div>
              )}
              <div className="truncate bg-diff-addition/15 px-2.5 py-1 text-diff-addition-foreground">
                {DIFF_LINES.splitAdded}
              </div>
              <div className="truncate bg-diff-addition/15 px-2.5 py-1 text-diff-addition-foreground">
                {DIFF_LINES.splitComment}
              </div>
              <div className="truncate px-2.5 py-1 text-muted-foreground">
                {DIFF_LINES.splitFooter}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
