import type { AcvilaIcon } from "@novnski/icons";
import type { ReactNode } from "react";

/** What a side panel section says before it has anything to show. */
export function PanelEmptyState(props: {
  readonly icon: AcvilaIcon;
  readonly title: ReactNode;
  readonly children?: ReactNode;
  readonly action?: ReactNode;
}) {
  const Icon = props.icon;
  return (
    <div className="m-auto flex flex-col items-center px-6 py-12 text-center text-balance">
      <span
        aria-hidden
        className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <Icon className="size-5.5" />
      </span>
      <p className="text-sm font-medium text-foreground">{props.title}</p>
      {props.children ? (
        <p className="mt-1 max-w-72 text-chrome text-muted-foreground">{props.children}</p>
      ) : null}
      {props.action ? <div className="mt-4">{props.action}</div> : null}
    </div>
  );
}
