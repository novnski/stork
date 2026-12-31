import { useAtomValue } from "@effect/atom-react";
import {
  approvalTextParts,
  FULL_ACCESS_OVERRIDE_QUESTION,
  fullAccessOverrideExplanation,
  PROJECT_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_QUESTION,
  pushHooksApprovalRows,
  type ThreadPendingApproval,
} from "@novnski/client-runtime/state/thread-requests";
import { AuthSettingsWriteScope } from "@novnski/contracts/auth";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import type {
  ProviderApprovalDecision,
  ProviderApprovalOption,
} from "@novnski/contracts/providerPolicy";
import { msg, plural, part as gtPart } from "gt-i18n";
import { useState } from "react";
import { ScrollView, ScrollViewContent, Text, TextInput, View } from "nitro-ui-renderer";

import { useFormattingLocale, useMessages } from "../../i18n/messages.ts";
import { useEnvironmentScope } from "../../state/server.ts";
import { respondingRequestsAtom, respondToApproval } from "../../state/threadRequests.ts";
import { Button } from "../../ui/Button.tsx";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";

export const NOOP_SELECT = () => {};

export const NO_LONGER_AVAILABLE = msg(
  "The provider process for this request is no longer available. Interrupt or restart the run to continue.",
);

export function Card(props: { readonly children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      layout={{ gap: 10, padding: 16, borderWidth: 1 }}
      style={{ background: theme.cardAlt, cornerRadius: 20, borderColor: theme.border }}
    >
      {props.children}
    </View>
  );
}

export function Eyebrow(props: { readonly children: string }) {
  const theme = useTheme();
  return (
    <Text fontSize={11} fontWeight="bold" color={theme.secondary}>
      {props.children.toUpperCase()}
    </Text>
  );
}

/** An answered request: a glyph and its one-line outcome. */
export function RequestOutcome(props: {
  readonly icon: string;
  readonly label: string;
  readonly onPress?: () => void;
}) {
  const theme = useTheme();
  const row = (
    <View
      layout={{
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 4,
        paddingRight: 4,
      }}
    >
      <Icon name={props.icon} size={13} color={theme.iconSubtle} />
      <Text fontSize={14} color={theme.muted} numberOfLines={2} layout={{ flex: 1 }}>
        {props.label}
      </Text>
    </View>
  );
  return props.onPress === undefined ? row : <Pressable onPress={props.onPress}>{row}</Pressable>;
}

export function RequestTitle(props: {
  readonly title: string;
  readonly detail?: string;
  readonly singleLine?: boolean;
}) {
  const theme = useTheme();
  return (
    <View layout={{ gap: 4 }}>
      <Text
        fontSize={16}
        fontWeight="bold"
        color={theme.foreground}
        numberOfLines={props.singleLine ? 1 : 0}
      >
        {props.title}
      </Text>
      {props.detail?.trim() ? (
        <Text fontSize={14} lineHeight={20} color={theme.muted}>
          {props.detail}
        </Text>
      ) : null}
    </View>
  );
}

export function RequestError(props: { readonly message: string | null }) {
  const theme = useTheme();
  return props.message === null ? null : (
    <Text fontSize={14} color={theme.danger}>
      {props.message}
    </Text>
  );
}

export function RequestNote(props: { readonly children: string }) {
  const theme = useTheme();
  return (
    <Text fontSize={12} lineHeight={17} color={theme.muted}>
      {props.children}
    </Text>
  );
}

/** A single-line field in a request card or sheet. Its text is the caller's to keep. */
export function RequestField(props: {
  readonly placeholder: string;
  readonly defaultValue?: string;
  readonly editable: boolean;
  readonly onChange: (text: string) => void;
}) {
  const theme = useTheme();
  return (
    <TextInput
      placeholder={props.placeholder}
      defaultValue={props.defaultValue ?? ""}
      onTextChanged={(change) => props.onChange(change.text)}
      onBeforeTextChange={(edit) => (props.editable ? edit.proposedText : edit.text)}
      layout={{
        height: 48,
        paddingLeft: 14,
        paddingRight: 14,
        borderWidth: 1,
      }}
      style={{
        background: theme.inputBackground,
        cornerRadius: 16,
        borderColor: theme.inputBorder,
      }}
    />
  );
}

const APPROVAL_LABELS = {
  command: msg("Command approval"),
  "file-change": msg("File change approval"),
  "file-read": msg("File read approval"),
  permission: msg("App permission approval"),
  "mcp-elicitation": msg("App access approval"),
} satisfies Record<ThreadPendingApproval["requestKind"], string>;

export const approvalLabel = (approval: ThreadPendingApproval) =>
  approval.pushHooks ? PUSH_HOOKS_APPROVAL_LABEL : APPROVAL_LABELS[approval.requestKind];

/** What an approval lets run, and why the agent asks. */
export function ApprovalDetails(props: {
  readonly approval: ThreadPendingApproval;
  /** Asks Acvila's own question too, where no title above does. */
  readonly asks?: boolean;
}) {
  const theme = useTheme();
  const m = useMessages();
  const locale = useFormattingLocale();
  const { approval } = props;
  const { pushHooks } = approval;
  const [explanationOpen, setExplanationOpen] = useState(false);
  const warning = approval.options?.find((option) => option.warning)?.warning;
  const detail = !pushHooks && approval.detail ? approvalTextParts(approval.detail) : null;
  const detailText = (parts: ReadonlyArray<{ readonly text: string }>) =>
    parts.map((part) => part.text).join("");
  return (
    <>
      {pushHooks && props.asks ? (
        <Text fontSize={16} fontWeight="semibold" color={theme.foreground}>
          {m(PUSH_HOOKS_APPROVAL_QUESTION)}
        </Text>
      ) : null}
      {pushHooks ? (
        <View layout={{ gap: 6 }}>
          {pushHooksApprovalRows(pushHooks, m).map((row) => (
            <View key={`${row.label}:${row.code}`} layout={{ gap: 2 }}>
              <Text fontSize={12} color={theme.muted}>
                {row.label}
              </Text>
              <Text fontSize={14} lineHeight={20} color={theme.foreground}>
                {row.name ? `${row.name}  ${row.code}` : row.code}
              </Text>
            </View>
          ))}
        </View>
      ) : detail ? (
        <>
          <ApprovalTextScroll text={detailText(detail.parts)} />
          {detail.hiddenLength > 0 ? (
            <>
              <Text fontSize={12} lineHeight={18} color={theme.warningForeground}>
                {m(
                  msg`${plural({ count: detail.hiddenLength }, { one: gtPart`… ${{ hidden: detail.hiddenLength.toLocaleString(locale) }} character in the middle is not shown.`, other: gtPart`… ${{ hidden: detail.hiddenLength.toLocaleString(locale) }} characters in the middle are not shown.` })} The text ends with:`,
                )}
              </Text>
              <ApprovalTextScroll text={detailText(detail.tail)} />
            </>
          ) : null}
        </>
      ) : null}
      {approval.reason ? (
        <Text fontSize={12} lineHeight={18} color={theme.warningForeground}>
          {approval.reason}
        </Text>
      ) : null}
      {approval.fullAccessOverride ? (
        <Pressable onPress={() => setExplanationOpen((open) => !open)} layout={{ gap: 4 }}>
          <Text fontSize={12} fontWeight="bold" color={theme.secondary}>
            {m(FULL_ACCESS_OVERRIDE_QUESTION)}
          </Text>
          {explanationOpen ? (
            <Text fontSize={12} lineHeight={18} color={theme.muted}>
              {fullAccessOverrideExplanation(approval.fullAccessOverride, m)}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {approval.responseCapability === "live" ? null : (
        <Text fontSize={14} lineHeight={20} color={theme.muted}>
          {m(NO_LONGER_AVAILABLE)}
        </Text>
      )}
      {warning ? (
        <Text fontSize={12} lineHeight={18} color={theme.warningForeground}>
          {warning}
        </Text>
      ) : null}
    </>
  );
}

const DEFAULT_APPROVAL_OPTIONS = [
  {
    decision: "decline",
    label: msg({ context: "verb, response to an approval request" })`Decline`,
  },
  { decision: "accept", label: msg("Approve once") },
  { decision: "acceptForSession", label: msg("Always allow this session") },
  { decision: "cancel", label: msg({ context: "verb, response to an approval request" })`Cancel` },
] as const;

/** The two plain answers side by side, and the provider's other ones in a menu. */
export function ApprovalActions(props: {
  readonly environmentId: EnvironmentId;
  readonly approval: ThreadPendingApproval;
  readonly canOperate: boolean;
  readonly onRespond: (decision: ProviderApprovalDecision) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { approval } = props;
  const canRememberApproval = useEnvironmentScope(props.environmentId, AuthSettingsWriteScope);
  const responding = useAtomValue(respondingRequestsAtom)[approval.requestId] === true;
  const disabled = approval.responseCapability !== "live" || responding || !props.canOperate;
  // Provider options carry labels the server wrote; only the built-in ones are translated.
  const options: ReadonlyArray<ProviderApprovalOption> =
    approval.options ??
    DEFAULT_APPROVAL_OPTIONS.map(({ decision, label }) => ({ decision, label: m(label) }));
  const answers = (["decline", "accept"] as const).flatMap(
    (decision) => options.find((option) => option.decision === decision) ?? [],
  );
  const others = options.filter(
    (option) => !answers.includes(option) && (option.scope !== "project" || canRememberApproval),
  );
  return (
    <>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {answers.map(({ decision, label }) => (
          <View key={decision} layout={{ flex: 1, minWidth: 0 }}>
            <Button
              label={label}
              tone={decision === "accept" ? "primary" : "secondary"}
              disabled={disabled}
              onPress={() => props.onRespond(decision)}
              fullWidth
              compact
            />
          </View>
        ))}
        {others.length === 0 ? null : (
          <View
            layout={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            style={{ background: theme.subtle, cornerRadius: 22, opacity: disabled ? 0.5 : 1 }}
          >
            <Icon name="ellipsis" size={16} color={theme.icon} />
            {disabled ? null : (
              <MenuOverlay
                accessibilityTitle={m(msg("More approval options"))}
                items={others.map((option) => ({
                  id: option.decision,
                  title: option.scope === "project" ? m(PROJECT_APPROVAL_LABEL) : option.label,
                  group: "",
                  on: false,
                }))}
                onSelect={(id) => {
                  const chosen = others.find(({ decision }) => decision === id);
                  if (chosen) props.onRespond(chosen.decision);
                }}
              />
            )}
          </View>
        )}
      </View>
      {props.canOperate ? null : (
        <Text fontSize={12} color={theme.muted}>
          {m(msg("This connection cannot respond to approvals."))}
        </Text>
      )}
    </>
  );
}

/** apps/mobile's PendingApprovalCard: what the agent asks to do and the provider's choices. */
export function PendingApprovalCard(props: {
  readonly threadRef: ScopedThreadRef;
  readonly approval: ThreadPendingApproval;
  readonly canOperate: boolean;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { approval } = props;
  const canRememberApproval = useEnvironmentScope(
    props.threadRef.environmentId,
    AuthSettingsWriteScope,
  );
  const responding = useAtomValue(respondingRequestsAtom)[approval.requestId] === true;
  const options: ReadonlyArray<ProviderApprovalOption> = approval.options ?? [
    { decision: "accept", label: m(msg("Allow once")) },
    { decision: "acceptForSession", label: m(msg("Allow session")) },
    {
      decision: "decline",
      label: m(msg({ context: "verb, rejects the approval request" })`Decline`),
    },
  ];
  const canRespond = approval.responseCapability === "live";
  return (
    <Card>
      <Eyebrow>{m(msg("Approval needed"))}</Eyebrow>
      <Text fontSize={18} fontWeight="bold" color={theme.foreground}>
        {approval.pushHooks
          ? m(PUSH_HOOKS_APPROVAL_QUESTION)
          : (approval.appName ?? approval.requestKind)}
      </Text>
      <ApprovalDetails approval={approval} />
      <View layout={{ gap: 8 }}>
        {options
          .filter((option) => option.scope !== "project" || canRememberApproval)
          .map((option) => (
            <Button
              key={option.decision}
              label={option.scope === "project" ? m(PROJECT_APPROVAL_LABEL) : option.label}
              tone={
                option.decision === "accept"
                  ? "primary"
                  : option.decision === "decline"
                    ? "danger"
                    : "secondary"
              }
              disabled={!canRespond || responding || !props.canOperate}
              onPress={() =>
                void respondToApproval(props.threadRef, approval.requestId, option.decision)
              }
              fullWidth
            />
          ))}
      </View>
      {props.canOperate ? null : (
        <Text fontSize={12} color={theme.muted}>
          {m(msg("This connection cannot respond to approvals."))}
        </Text>
      )}
    </Card>
  );
}

function ApprovalTextScroll(props: { readonly text: string }) {
  const theme = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      isNestedScrollingEnabled
      layout={{ flex: undefined, maxHeight: 160 }}
    >
      <ScrollViewContent>
        <Text fontSize={14} lineHeight={20} color={theme.secondary}>
          {props.text}
        </Text>
      </ScrollViewContent>
    </ScrollView>
  );
}

export function StopOverlay(props: { readonly onStop: () => void }) {
  const m = useMessages();
  return (
    <MenuOverlay
      items={[]}
      onSelect={NOOP_SELECT}
      accessibilityTitle={m(msg({ context: "verb, button" })`Stop`)}
      onPress={props.onStop}
    />
  );
}
