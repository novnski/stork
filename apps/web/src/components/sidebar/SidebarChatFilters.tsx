import { useGT, useMessages } from "gt-react";
import { SlidersHorizontalIcon } from "@novnski/icons";
import {
  CHAT_HEADINGS,
  CHAT_VIEWS,
  PRIORITY_CHOICES,
  togglePriority,
  type ChatHeading,
} from "@novnski/client-runtime/sidebar-chats";
import type { SidebarChatFilters } from "@novnski/contracts/settings";
import { updateClientSettings } from "../../hooks/useSettings";
import { Button } from "../ui/button";
import { Menu, MenuCheckboxItem, MenuPopup, MenuTrigger } from "../ui/menu";

export function SidebarChatTabs({
  filters,
  count,
  onChange,
}: {
  filters: SidebarChatFilters;
  count: number;
  onChange: (view: SidebarChatFilters["view"]) => void;
}) {
  const m = useMessages();
  const gt = useGT();
  return (
    <div
      role="group"
      aria-label={gt`Filter chats`}
      className="flex min-w-0 items-center gap-1 overflow-x-auto px-1 pt-0.5 pb-1.5 [scrollbar-width:none]"
    >
      {CHAT_VIEWS.map(({ id, label }) => (
        <button
          type="button"
          key={id}
          data-chat-view={id}
          aria-pressed={filters.view === id}
          onClick={() => onChange(id)}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-2.5 text-chrome font-medium whitespace-nowrap text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:border-sidebar-border aria-pressed:bg-sidebar-row-active aria-pressed:text-sidebar-foreground"
        >
          {m(label)}
          {id === "needs" && count > 0 ? (
            <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-warning-surface px-1 text-2xs font-semibold text-warning-foreground tabular-nums">
              {count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function SidebarChatHeading({
  heading,
  filters,
  adjustable,
}: {
  heading: ChatHeading;
  filters: SidebarChatFilters;
  adjustable: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <div className="flex h-9 items-center justify-between px-2.5 text-chrome font-medium text-sidebar-muted-foreground">
      {m(CHAT_HEADINGS[heading])}
      {adjustable ? (
        <Menu>
          <MenuTrigger
            render={
              <Button variant="ghost-muted" size="icon-xs" aria-label={gt`Show in Priority`} />
            }
          >
            <SlidersHorizontalIcon aria-hidden className="size-4" />
          </MenuTrigger>
          <MenuPopup align="end">
            {PRIORITY_CHOICES.map(({ id, label }) => (
              <MenuCheckboxItem
                key={id}
                checked={filters.priority.includes(id)}
                disabled={filters.priority.length === 1 && filters.priority[0] === id}
                closeOnClick={false}
                onCheckedChange={() =>
                  updateClientSettings({ sidebarChatFilters: togglePriority(filters, id) })
                }
              >
                {m(label)}
              </MenuCheckboxItem>
            ))}
          </MenuPopup>
        </Menu>
      ) : null}
    </div>
  );
}
