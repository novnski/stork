import { createContext, use, type ComponentProps, type ReactNode } from "react";

import { cn } from "../../lib/utils";

export const ThreadOverviewContext = createContext(false);

export function ThreadDetailsSection({
  headingId,
  title,
  actions,
  separated = true,
  showHeading = true,
  children,
  ...props
}: Omit<ComponentProps<"section">, "className" | "style" | "title" | "aria-labelledby"> & {
  headingId: string;
  title: string;
  actions?: ReactNode;
  separated?: boolean;
  showHeading?: boolean;
}) {
  const overview = use(ThreadOverviewContext);
  return (
    <section
      {...props}
      aria-labelledby={showHeading ? headingId : undefined}
      aria-label={showHeading ? undefined : title}
      // A row can still render nothing (a fresh draft quiets Git actions), so an empty section
      // collapses, and a divider only follows a section that has content.
      className={cn(
        "has-[>div:last-child:empty]:hidden",
        overview && "has-[>div:last-child>div:only-child:empty]:hidden",
        overview ? "pb-5" : "px-2 pt-2 pb-2.5",
        !overview &&
          separated &&
          "border-border/65 [section:not(:has(>div:last-child:empty))~&]:border-t",
      )}
    >
      <div
        className={cn(
          "flex min-w-0 items-center justify-between gap-2 px-2.5",
          overview ? "mb-2" : "mb-1",
          actions ? "min-h-8" : "min-h-5",
          !showHeading && "hidden",
        )}
      >
        <h3
          id={headingId}
          className={cn(
            "min-w-0 truncate text-muted-foreground select-none",
            overview ? "text-chrome" : "text-2xs font-medium",
          )}
        >
          {title}
        </h3>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
      {overview ? (
        <div className="min-w-0 rounded-2xl border border-border/70 bg-card p-1.5">{children}</div>
      ) : (
        children
      )}
    </section>
  );
}
