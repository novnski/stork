import {
  NAVIGATION_ENTRY_LABELS,
  OPTIONAL_NAVIGATION_ENTRIES,
} from "@novnski/client-runtime/navigation-entries";
import { T, useGT, useMessages } from "gt-react";
import { ChartNoAxesColumnIcon, CheckIcon, SettingsIcon } from "@novnski/icons";

import { cn } from "~/lib/utils";
import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { IssueGlyph } from "../issue/issuePresentation";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

const NAVIGATION_ENTRY_ICONS = {
  pullRequests: PullRequestGlyph.pullRequest,
  issues: IssueGlyph.issue,
  usage: ChartNoAxesColumnIcon,
} as const;

export function SidebarNavigationSettings() {
  const gt = useGT();
  const m = useMessages();
  const setting = useSearchableSetting();
  const [hidden, setHidden] = useHiddenNavigationEntries();

  return (
    <SettingsRow
      {...setting("navigation-entries")}
      devicePreference
      description={
        <T>
          Choose which top-level pages appear in the sidebar footer. Settings always stays visible.
          Saved on this device.
        </T>
      }
      resetAction={
        hidden.length > 0 ? (
          <SettingResetButton
            ariaLabel={gt`Show all navigation entries`}
            onClick={() => setHidden([])}
          />
        ) : null
      }
    >
      <div className="mt-2 mb-2 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          aria-label={gt`Sidebar footer navigation preview`}
          className="inline-flex w-fit items-center rounded-xl border border-border/75 bg-background/70 p-2"
        >
          <div className="flex items-center gap-1.5 rounded-lg border border-border/75 bg-sidebar px-2 py-1.5">
            <span className="flex size-7 items-center justify-center rounded-full border border-sidebar-border bg-card text-sidebar-foreground shadow-2xs">
              <SettingsIcon className="size-3.5" aria-hidden />
            </span>
            {OPTIONAL_NAVIGATION_ENTRIES.filter((entry) => !hidden.includes(entry)).map((entry) => {
              const Icon = NAVIGATION_ENTRY_ICONS[entry];
              return (
                <span
                  key={entry}
                  className="flex size-7 items-center justify-center rounded-full border border-sidebar-border bg-card text-sidebar-foreground shadow-2xs"
                >
                  <Icon className="size-3.5" aria-hidden />
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {OPTIONAL_NAVIGATION_ENTRIES.map((entry) => {
            const Icon = NAVIGATION_ENTRY_ICONS[entry];
            const label = m(NAVIGATION_ENTRY_LABELS[entry]);
            const visible = !hidden.includes(entry);
            return (
              <button
                key={entry}
                type="button"
                aria-pressed={visible}
                onClick={() =>
                  setHidden((current) =>
                    visible ? [...current, entry] : current.filter((value) => value !== entry),
                  )
                }
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  visible
                    ? "border-primary/45 bg-primary/10 text-foreground"
                    : "border-border/80 bg-transparent text-muted-foreground hover:border-foreground/25 hover:text-foreground",
                )}
              >
                {visible ? (
                  <CheckIcon className="size-3 shrink-0 text-primary" aria-hidden />
                ) : null}
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </SettingsRow>
  );
}
