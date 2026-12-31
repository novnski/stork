import type { ReactNode } from "react";

/**
 * What stands where the composer would for a thread that takes no messages: a small note, so it
 * is not mistaken for a field to type in. `actions` sit at its trailing edge.
 */
export function ReadOnlyComposerBar(props: {
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <div
      data-composer-read-only
      className="surface-glass mx-auto flex min-h-9 w-fit max-w-full items-center gap-1.5 rounded-full border border-border/70 px-3.5 py-0.75 text-xs text-muted-foreground has-[>button]:pe-1 [&>svg]:size-3.5 [&>svg]:shrink-0"
    >
      {props.children}
      {props.actions}
    </div>
  );
}
