import {
  FULL_ACCESS_OVERRIDE_QUESTION,
  fullAccessOverrideExplanation,
  PUSH_HOOKS_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_QUESTION,
} from "@novnski/client-runtime/state/thread-requests";
import { msg, T, useMessages, type Msg } from "gt-react";
import { ShieldIcon } from "@novnski/icons";
import { memo, use } from "react";
import { type PendingApproval } from "../../session-logic";
import { InlineButton } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { ApprovalText } from "./ApprovalText";
import { ComposerPendingApprovalActions } from "./ComposerPendingApprovalActions";
import { PushHooksApprovalDetails } from "./PushHooksApprovalDetails";
import { TimelineRowCtx } from "./timelineRowContext";

const APPROVAL_PRESENTATION = {
  command: {
    label: msg("Command approval"),
    detailLabel: msg({ context: "noun, shell command awaiting approval" })`Command`,
  },
  "file-change": { label: msg("File change approval"), detailLabel: msg("File change") },
  "file-read": { label: msg("File read approval"), detailLabel: msg("File to read") },
  permission: { label: msg("App permission approval"), detailLabel: msg("Permission request") },
  "mcp-elicitation": { label: msg("App access approval"), detailLabel: msg("App access request") },
} satisfies Record<PendingApproval["requestKind"], { label: string; detailLabel: string | Msg }>;

/** What an approval lets run, where, and why the agent asks. */
export function ApprovalRequestDetails({
  approval,
  checkout,
}: {
  readonly approval: PendingApproval;
  readonly checkout: string | undefined;
}) {
  const m = useMessages();
  const presentation = APPROVAL_PRESENTATION[approval.requestKind];
  const { pushHooks } = approval;
  return (
    <>
      <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-background px-2.5 py-2">
        {pushHooks ? (
          <>
            <span className="block min-w-0 text-foreground select-text! wrap-anywhere">
              {m(PUSH_HOOKS_APPROVAL_QUESTION)}
            </span>
            <PushHooksApprovalDetails pushHooks={pushHooks} />
          </>
        ) : (
          <ApprovalText
            text={approval.detail || m(presentation.label)}
            label={m(presentation.detailLabel)}
            {...(approval.requestKind === "command"
              ? {}
              : { className: "font-sans text-muted-foreground" })}
          />
        )}
      </div>
      {checkout &&
      !pushHooks &&
      (approval.requestKind === "command" || approval.requestKind.startsWith("file-")) ? (
        <p className="select-text text-muted-foreground wrap-anywhere">
          <T>Checkout</T> · <bdi className="font-mono">{checkout}</bdi>
        </p>
      ) : null}
      {approval.reason ? (
        <p className="text-muted-foreground select-text wrap-anywhere">{approval.reason}</p>
      ) : null}
    </>
  );
}

export const approvalLabel = (approval: PendingApproval) =>
  approval.pushHooks
    ? PUSH_HOOKS_APPROVAL_LABEL
    : APPROVAL_PRESENTATION[approval.requestKind].label;

/** Why Acvila asks although the thread runs with full access. */
export function ApprovalOverrideReason({ approval }: { readonly approval: PendingApproval }) {
  const m = useMessages();
  if (!approval.fullAccessOverride) return null;
  return (
    <Popover>
      <PopoverTrigger openOnHover render={<InlineButton tone="muted" />}>
        {m(FULL_ACCESS_OVERRIDE_QUESTION)}
      </PopoverTrigger>
      <PopoverPopup
        aria-label={m(FULL_ACCESS_OVERRIDE_QUESTION)}
        tooltipStyle
        side="top"
        className="max-w-[min(22rem,calc(100vw-2rem))] whitespace-normal"
      >
        {fullAccessOverrideExplanation(approval.fullAccessOverride, m)}
      </PopoverPopup>
    </Popover>
  );
}

/** A pending approval as one card: what is asked, the request itself, then the answers. */
export const TimelinePendingApprovalRow = memo(function TimelinePendingApprovalRow({
  approval,
}: {
  approval: PendingApproval;
}) {
  const {
    respondingRequestIds,
    canOperateThread,
    onRespondToApproval,
    activeThreadEnvironmentId,
    markdownCwd,
  } = use(TimelineRowCtx);
  const m = useMessages();
  const label = approvalLabel(approval);
  const canRespond = approval.responseCapability === "live";
  return (
    <div
      role="group"
      aria-label={m(label)}
      data-v2-item-type="approval_request"
      className="my-1.5 flex min-w-0 flex-col gap-2.5 rounded-xl border border-border/60 bg-card p-3 text-xs"
    >
      <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <ShieldIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="min-w-0 text-sm font-medium text-foreground wrap-anywhere">
              {m(label)}
            </span>
            {approval.appName ? (
              <span className="min-w-0 truncate text-muted-foreground">{approval.appName}</span>
            ) : null}
          </div>
        </div>
        {approval.fullAccessOverride ? (
          <span className="ms-auto">
            <ApprovalOverrideReason approval={approval} />
          </span>
        ) : null}
      </div>
      <ApprovalRequestDetails approval={approval} checkout={markdownCwd} />
      {canRespond ? (
        onRespondToApproval ? (
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <ComposerPendingApprovalActions
              environmentId={activeThreadEnvironmentId}
              requestId={approval.requestId}
              disabled={!canOperateThread}
              isResponding={respondingRequestIds.includes(approval.requestId)}
              canRespond={canRespond}
              options={approval.options}
              onRespondToApproval={onRespondToApproval}
            />
          </div>
        ) : null
      ) : (
        <p className="text-warning-foreground">
          <T>Provider process is gone. Interrupt or restart the run to respond.</T>
        </p>
      )}
    </div>
  );
});
