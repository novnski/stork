import { Button } from "../../components/ui/Button";
import { AuthSettingsWriteScope } from "@novnski/contracts/auth";
import type { EnvironmentId, RuntimeRequestId } from "@novnski/contracts/baseSchemas";
import type {
  ProviderApprovalDecision,
  ProviderApprovalOption,
} from "@novnski/contracts/providerPolicy";
import {
  type ApprovalTextPart,
  approvalTextParts,
  FULL_ACCESS_OVERRIDE_QUESTION,
  fullAccessOverrideExplanation,
  PROJECT_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_QUESTION,
  pushHooksApprovalRows,
} from "@novnski/client-runtime/state/thread-requests";
import { msg, T, useGT, useMessages, plural, part as gtPart } from "gt-react-native";
import { type ComponentRef, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Menu } from "../../components/ui/Menu";
import { useFormattingLocale } from "../../i18n/formattingLocale";
import type { PendingApproval } from "@novnski/client-runtime/work-log/thread-feed";
import { cn } from "../../lib/cn";
import { useEnvironmentScope } from "../../state/session";

const APPROVAL_LABELS = {
  command: msg("Command approval"),
  "file-change": msg("File change approval"),
  "file-read": msg("File read approval"),
  permission: msg("App permission approval"),
  "mcp-elicitation": msg("App access approval"),
} satisfies Record<PendingApproval["requestKind"], string>;

export const approvalLabel = (approval: PendingApproval) =>
  approval.pushHooks ? PUSH_HOOKS_APPROVAL_LABEL : APPROVAL_LABELS[approval.requestKind];

interface ApprovalAnswerProps {
  readonly environmentId: EnvironmentId;
  readonly canOperateThread: boolean;
  readonly approval: PendingApproval;
  readonly responding: boolean;
  readonly onRespond: (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => Promise<unknown>;
}

/** An approval another thread waits for, on a card of its own. */
export function PendingApprovalCard(props: ApprovalAnswerProps) {
  const m = useMessages();
  const { approval } = props;
  return (
    <View className="gap-2.5 rounded-[20px] border border-border bg-card-alt p-4">
      <ApprovalTitle title={m(approvalLabel(approval))} appName={approval.appName} />
      <ApprovalRequestDetails approval={approval} />
      <ApprovalActions {...props} />
    </View>
  );
}

function ApprovalTitle(props: { readonly title: string; readonly appName: string | undefined }) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className="shrink-0 font-acvila-semibold text-sm">{props.title}</Text>
      <Text className="min-w-0 flex-1 text-sm text-foreground-muted" numberOfLines={1}>
        {props.appName}
      </Text>
    </View>
  );
}

/** What an approval lets run, and why the agent asks. */
export function ApprovalRequestDetails(props: { readonly approval: PendingApproval }) {
  const gt = useGT();
  const m = useMessages();
  const locale = useFormattingLocale();
  const { approval } = props;
  const warning = approval.options?.find((option) => option.warning)?.warning;
  const [explanationOpen, setExplanationOpen] = useState(false);
  // Acvila's own question reads as the app asking: a plain sentence, then what it names.
  const { pushHooks } = approval;
  const detail = !pushHooks && approval.detail ? approvalTextParts(approval.detail) : null;
  return (
    <View className="gap-2.5">
      {pushHooks ? (
        <View className="gap-1.5">
          <Text className="text-base">{m(PUSH_HOOKS_APPROVAL_QUESTION)}</Text>
          {pushHooksApprovalRows(pushHooks, m).map((row, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- rows never reorder and two hooks may read alike
            <View key={index} className="gap-0.5">
              <Text className="font-sans text-xs text-foreground-muted">{row.label}</Text>
              <Text selectable className="font-sans text-sm leading-normal text-foreground">
                {row.name ? `${row.name}  ` : null}
                <Text className="font-mono text-sm text-foreground">{row.code}</Text>
              </Text>
            </View>
          ))}
        </View>
      ) : detail ? (
        <>
          <ApprovalTextScroll parts={detail.parts} />
          {detail.hiddenLength > 0 ? (
            <>
              <Text className="font-sans text-xs leading-normal text-warning-foreground">
                {gt`${plural(
                  { count: detail.hiddenLength },
                  {
                    one: gtPart`… ${{ hidden: detail.hiddenLength.toLocaleString(locale) }} character in the middle is not shown.`,
                    other: gtPart`… ${{ hidden: detail.hiddenLength.toLocaleString(locale) }} characters in the middle are not shown.`,
                  },
                )} The text ends with:`}
              </Text>
              <ApprovalTextScroll parts={detail.tail} fromEnd />
            </>
          ) : null}
        </>
      ) : null}
      {approval.reason ? (
        <Text className="font-sans text-xs leading-normal text-warning-foreground">
          {approval.reason}
        </Text>
      ) : null}
      {approval.fullAccessOverride ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: explanationOpen }}
          onPress={() => setExplanationOpen((open) => !open)}
        >
          <Text className="font-acvila-bold text-xs text-foreground-secondary underline">
            {m(FULL_ACCESS_OVERRIDE_QUESTION)}
          </Text>
          {explanationOpen ? (
            <Text className="mt-1 font-sans text-xs leading-normal text-foreground-muted">
              {fullAccessOverrideExplanation(approval.fullAccessOverride, m)}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {approval.responseCapability === "live" ? null : (
        <Text className="font-sans text-sm leading-5 text-foreground-muted">
          <T>
            The provider process for this request is no longer available. Interrupt or restart the
            run to continue.
          </T>
        </Text>
      )}
      {warning ? (
        <Text className="font-sans text-xs leading-normal text-warning-foreground">{warning}</Text>
      ) : null}
    </View>
  );
}

/** Decline and approve side by side; the longer-lasting answers wait in the menu. */
export function ApprovalActions(props: ApprovalAnswerProps) {
  const gt = useGT();
  const m = useMessages();
  const { approval } = props;
  const canRememberApproval = useEnvironmentScope(props.environmentId, AuthSettingsWriteScope);
  const options: ReadonlyArray<ProviderApprovalOption> = approval.options ?? [
    {
      decision: "decline",
      label: gt({ context: "verb, response to an approval request" })`Decline`,
    },
    { decision: "acceptForSession", label: gt`Always allow this session` },
    { decision: "accept", label: gt`Approve once` },
  ];
  const more = options.filter(
    (option) =>
      option.decision !== "decline" &&
      option.decision !== "accept" &&
      (option.scope !== "project" || canRememberApproval),
  );
  const disabled =
    approval.responseCapability !== "live" || props.responding || !props.canOperateThread;
  const respond = (decision: ProviderApprovalDecision) =>
    void props.onRespond(approval.requestId, decision);
  const moreTrigger = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gt`More approval options`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      className={cn(
        "size-11 items-center justify-center rounded-full bg-secondary active:opacity-70 android:size-12",
        disabled && "opacity-50",
      )}
    >
      <SymbolView
        name="ellipsis"
        size={16}
        tintColorClassName="accent-secondary-foreground"
        type="monochrome"
      />
    </Pressable>
  );
  return (
    <>
      <View className="flex-row items-center gap-2">
        {(["decline", "accept"] as const).map((decision) => {
          const option = options.find((candidate) => candidate.decision === decision);
          return option ? (
            <View key={decision} className="min-w-0 flex-1">
              <Button
                label={option.label}
                tone={decision === "accept" ? "primary" : "secondary"}
                disabled={disabled}
                onPress={() => respond(decision)}
                fullWidth
              />
            </View>
          ) : null;
        })}
        {more.length === 0 ? null : disabled ? (
          moreTrigger
        ) : (
          <Menu
            accessible
            accessibilityRole="button"
            accessibilityLabel={gt`More approval options`}
            actions={more.map((option) => ({
              id: option.decision,
              title: option.scope === "project" ? m(PROJECT_APPROVAL_LABEL) : option.label,
            }))}
            onPressAction={({ nativeEvent }) => {
              const option = more.find((candidate) => candidate.decision === nativeEvent.event);
              if (option) respond(option.decision);
            }}
          >
            {moreTrigger}
          </Menu>
        )}
      </View>
      {!props.canOperateThread ? (
        <Text className="font-sans text-xs text-foreground-muted">
          <T>This connection cannot respond to approvals.</T>
        </Text>
      ) : null}
    </>
  );
}

/**
 * Approval text in a height-capped box that scrolls on its own, so long prompts never push
 * the approval buttons off-screen. When `fromEnd` is set, the box opens on its last line.
 */
function ApprovalTextScroll(props: {
  readonly parts: ReadonlyArray<ApprovalTextPart>;
  readonly fromEnd?: boolean;
}) {
  const box = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <ScrollView
      ref={box}
      className="max-h-40 grow-0"
      nestedScrollEnabled
      alwaysBounceVertical={false}
      onContentSizeChange={
        props.fromEnd ? () => box.current?.scrollToEnd({ animated: false }) : undefined
      }
    >
      <ApprovalTextParts parts={props.parts} />
    </ScrollView>
  );
}

function ApprovalTextParts(props: { readonly parts: ReadonlyArray<ApprovalTextPart> }) {
  return (
    <Text className="font-sans text-sm leading-normal text-foreground-secondary">
      {props.parts.map((part, index) =>
        part.named ? (
          // Tinted only: a second font inside wrapped lines makes Android lay the text out shorter
          // than it draws, which cuts off its last lines.
          // oxlint-disable-next-line react/no-array-index-key -- parts never reorder and two may read alike
          <Text key={index} className="text-warning-foreground">
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}
