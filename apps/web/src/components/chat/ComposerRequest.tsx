import { MessageCircleQuestionIcon, XIcon } from "@novnski/icons";
import { T, useGT, useMessages } from "gt-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import type { PendingApproval, PendingUserInput } from "../../session-logic";
import { InlineButton } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { resumeRequest, usePostponedRequestIds } from "./postponedRequests";
import { approvalLabel } from "./TimelinePendingApprovalRow";

/**
 * What the agent waits for, in the composer's own card: the one place the user always looks. The
 * composer below it stays the way to answer in words.
 */
export function ComposerRequest({
  title,
  detail,
  position,
  onLater,
  dismiss,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  readonly title: ReactNode;
  readonly detail?: string | null | undefined;
  readonly position?: ReactNode;
  readonly onLater: () => void;
  readonly dismiss?:
    | { readonly label: string; readonly disabled: boolean; readonly onDismiss: () => void }
    | undefined;
}) {
  return (
    <section
      data-composer-request=""
      className={cn(
        "relative z-1 flex max-h-[min(34rem,62dvh)] flex-col gap-2 px-3.5 pt-3 pb-2.5 transition-[opacity,translate] duration-300 ease-out starting:opacity-0 motion-safe:starting:translate-y-3",
        className,
      )}
      {...props}
    >
      <header className="flex min-h-7 min-w-0 shrink-0 items-center gap-2 px-1 text-chrome text-muted-foreground">
        <span className="shrink-0 font-semibold text-foreground">{title}</span>
        <span className="min-w-0 flex-1 truncate" dir={textDirection(detail ?? "")}>
          {detail}
        </span>
        {position ? <span className="shrink-0 tabular-nums">{position}</span> : null}
        <InlineButton data-composer-request-later tone="muted" onClick={onLater}>
          <T context="verb, puts a question off">Later</T>
        </InlineButton>
        {dismiss ? (
          <SharedTooltipTrigger
            label={dismiss.label}
            render={
              <button
                type="button"
                aria-label={dismiss.label}
                disabled={dismiss.disabled}
                data-pending-user-input-dismiss
                onClick={dismiss.onDismiss}
                className="-me-1 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default disabled:opacity-50"
              />
            }
          >
            <XIcon className="size-3.5" aria-hidden />
          </SharedTooltipTrigger>
        ) : null}
      </header>
      {children}
    </section>
  );
}

/** Drawn over the composer while it holds a request: a border no one scrolls past. */
export function ComposerRequestRing() {
  return (
    <span
      aria-hidden
      data-composer-request-ring=""
      className="pointer-events-none absolute inset-x-0 top-(--composer-grow-top) bottom-(--composer-grow-bottom) z-30 rounded-3xl border-2 border-primary ring-4 ring-primary/20 transition-opacity duration-300 starting:opacity-0 in-[html[data-composer-style=classic]]:rounded-2xl"
    />
  );
}

/** The reminder that stays above the composer after "Later", until the request is answered. */
export function PostponedRequests(props: {
  readonly questions: ReadonlyArray<PendingUserInput>;
  readonly approvals: ReadonlyArray<PendingApproval>;
}) {
  const gt = useGT();
  const m = useMessages();
  const postponed = usePostponedRequestIds();
  const question = props.questions.find(({ requestId }) => postponed.has(requestId));
  const request = question ?? props.approvals.find(({ requestId }) => postponed.has(requestId));
  if (request === undefined) return null;
  const text =
    "questions" in request ? (request.questions[0]?.question ?? "") : m(approvalLabel(request));
  return (
    <div className="flex justify-center pb-2">
      <button
        type="button"
        data-postponed-request=""
        aria-label={gt`Needs your answer: ${{ question: text }}`}
        onClick={() => resumeRequest(request.requestId)}
        className="pointer-events-auto flex h-9 max-w-[min(100%,30rem)] cursor-pointer items-center gap-2 rounded-full bg-primary ps-3 pe-4 text-sm text-primary-foreground shadow-md transition-[opacity,scale,background-color] duration-200 outline-none starting:opacity-0 motion-safe:starting:scale-75 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-foreground"
      >
        <MessageCircleQuestionIcon className="size-4 shrink-0" aria-hidden />
        <span className="shrink-0 font-semibold">
          <T>Needs your answer</T>
        </span>
        <span className="min-w-0 truncate opacity-85" dir={textDirection(text)}>
          {text}
        </span>
      </button>
    </div>
  );
}
