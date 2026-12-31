import { ArrowLeftIcon, EllipsisIcon } from "@novnski/icons";
import { useGT } from "gt-react";
import type { ComponentProps, ReactNode } from "react";

import { textDirection } from "~/textDirection";
import { Button } from "../ui/button";
import { Menu, MenuPopup, MenuTrigger } from "../ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** Who a chat in the side panel is with, laid out as the main chat's header is. */
export function ConversationPaneHeader(props: {
  readonly title: string;
  readonly avatar?: ReactNode;
  readonly status?: ReactNode;
  /** Shown when the name is selected, under the title in full. */
  readonly details?: ReactNode;
  readonly actions?: ReactNode;
  readonly menu?: ReactNode;
  readonly onBackToSubagents?: (() => void) | undefined;
}) {
  const gt = useGT();
  const direction = textDirection(props.title);
  return (
    <div className="flex h-13 shrink-0 items-center gap-1 px-2">
      {props.onBackToSubagents ? (
        <PaneHeaderAction label={gt`Back to subagents`} onClick={props.onBackToSubagents}>
          <ArrowLeftIcon />
        </PaneHeaderAction>
      ) : null}
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl px-1.5 py-1 text-start outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-popup-open:bg-accent/60"
            />
          }
        >
          {props.avatar}
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm/4.5 font-medium" dir={direction}>
              {props.title}
            </span>
            <span className="flex min-w-0 items-center gap-1 text-xs/4 text-muted-foreground tabular-nums">
              {props.status}
            </span>
          </span>
        </PopoverTrigger>
        <PopoverPopup width="md" padding="compact" align="start">
          <div className="flex max-h-80 flex-col gap-2 overflow-auto text-sm wrap-anywhere">
            <strong dir={direction}>{props.title}</strong>
            {props.details}
          </div>
        </PopoverPopup>
      </Popover>
      {props.actions}
      {props.menu ? (
        <Menu>
          <MenuTrigger
            render={
              <Button variant="ghost-muted" size="icon-sm" aria-label={gt`More actions`}>
                <EllipsisIcon />
              </Button>
            }
          />
          <MenuPopup align="end">{props.menu}</MenuPopup>
        </Menu>
      ) : null}
    </div>
  );
}

export function PaneHeaderAction({
  label,
  children,
  ...props
}: { readonly label: string } & Pick<
  ComponentProps<typeof Button>,
  "children" | "disabled" | "onClick" | "aria-pressed"
>) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          variant={props["aria-pressed"] ? "secondary" : "ghost-muted"}
          size="icon-sm"
          aria-label={label}
          {...props}
        >
          {children}
        </Button>
      }
      label={label}
      side="bottom"
    />
  );
}
