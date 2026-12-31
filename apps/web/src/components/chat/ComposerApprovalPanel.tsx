import type { ProviderApprovalDecision } from "@novnski/contracts/providerPolicy";
import type { EnvironmentId, RuntimeRequestId } from "@novnski/contracts/baseSchemas";
import { T, useMessages } from "gt-react";

import type { PendingApproval } from "../../session-logic";
import { ComposerPendingApprovalActions } from "./ComposerPendingApprovalActions";
import { ComposerRequest } from "./ComposerRequest";
import { postponeRequest } from "./postponedRequests";
import {
  approvalLabel,
  ApprovalOverrideReason,
  ApprovalRequestDetails,
} from "./TimelinePendingApprovalRow";

/** An approval in the composer, asked the way a question is. */
export function ComposerApprovalPanel(props: {
  readonly approval: PendingApproval;
  /** Approvals waiting behind this one. */
  readonly waitingCount: number;
  readonly environmentId: EnvironmentId;
  readonly checkout: string | undefined;
  readonly disabled: boolean;
  readonly isResponding: boolean;
  readonly onRespond: (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => Promise<unknown>;
}) {
  const { approval } = props;
  const m = useMessages();
  const canRespond = approval.responseCapability === "live";
  return (
    <ComposerRequest
      aria-label={m(approvalLabel(approval))}
      data-v2-item-type="approval_request"
      title={m(approvalLabel(approval))}
      detail={approval.appName}
      position={props.waitingCount > 0 ? `1/${props.waitingCount + 1}` : undefined}
      onLater={() => postponeRequest(approval.requestId)}
    >
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain px-1 text-xs">
        <ApprovalRequestDetails approval={approval} checkout={props.checkout} />
        <span className="empty:hidden">
          <ApprovalOverrideReason approval={approval} />
        </span>
      </div>
      {canRespond ? (
        <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 px-1">
          <ComposerPendingApprovalActions
            large
            environmentId={props.environmentId}
            requestId={approval.requestId}
            disabled={props.disabled}
            isResponding={props.isResponding}
            canRespond={canRespond}
            options={approval.options}
            onRespondToApproval={props.onRespond}
          />
        </div>
      ) : (
        <p className="px-1 text-xs text-warning-foreground">
          <T>Provider process is gone. Interrupt or restart the run to respond.</T>
        </p>
      )}
    </ComposerRequest>
  );
}
