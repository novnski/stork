import { useMessages } from "gt-react-native";
import type { ComponentProps } from "react";
import { ScrollView } from "react-native";
import type { DerivedValue } from "react-native-reanimated";

import { postponeRequest } from "../../state/postponed-requests";
import { ComposerRequest } from "./ComposerRequest";
import { ApprovalActions, approvalLabel, ApprovalRequestDetails } from "./PendingApprovalCard";

/** An approval above the composer, asked the way a question is. */
export function ComposerApprovalCard(
  props: ComponentProps<typeof ApprovalActions> & {
    /** Approvals waiting behind this one. */
    readonly waitingCount: number;
    readonly maxHeight: DerivedValue<number>;
  },
) {
  const m = useMessages();
  const { approval, waitingCount, maxHeight, ...answer } = props;
  return (
    <ComposerRequest
      title={m(approvalLabel(approval))}
      detail={approval.appName}
      position={waitingCount > 0 ? `1/${waitingCount + 1}` : undefined}
      maxHeight={maxHeight}
      onLater={() => postponeRequest(approval.requestId)}
    >
      <ScrollView
        className="min-h-0 shrink"
        bounces={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <ApprovalRequestDetails approval={approval} />
      </ScrollView>
      <ApprovalActions approval={approval} {...answer} />
    </ComposerRequest>
  );
}
