import { useAtomValue } from "@effect/atom-react";
import {
  buildPendingUserInputAnswers,
  isPendingUserInputOptionSelected,
} from "@novnski/client-runtime/state/pending-user-input";
import type {
  ThreadPendingApproval,
  ThreadPendingUserInput,
  ThreadUserInputQuestion,
} from "@novnski/client-runtime/state/thread-requests";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { msg } from "gt-i18n";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ScrollView,
  ScrollViewContent,
  Text,
  TextInput,
  useKeyboardInset,
  View,
} from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import {
  dismissUserInput,
  postponeRequest,
  respondingRequestsAtom,
  respondToApproval,
  resumeRequest,
  selectUserInputOption,
  setUserInputCustomAnswer,
  submitUserInput,
  userInputDrafts,
  userInputDraftsAtom,
} from "../../state/threadRequests.ts";
import { Button } from "../../ui/Button.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { useEntrance } from "../../ui/motion.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { colorWithAlpha, useTheme } from "../../ui/theme.ts";
import { useScreenSize } from "./embedWidth.ts";
import { MessageMarkdown } from "./MessageMarkdown.tsx";
import {
  ApprovalActions,
  ApprovalDetails,
  approvalLabel,
  NO_LONGER_AVAILABLE,
  NOOP_SELECT,
  StopOverlay,
} from "./RequestCards.tsx";

const AUTO_ADVANCE_MS = 200;
/** Where each request was left, for a question put off with "Later". */
const openQuestionByRequest = new Map<string, number>();
// Room for the navigation bar above a card that the keyboard lifts.
const TOP_RESERVE = 120;
const MIN_HEIGHT = 200;
const HEADER = { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 } as const;
const ACTIONS = { flexDirection: "row", alignItems: "center", gap: 8 } as const;
const ROUND = { width: 44, height: 44, alignItems: "center", justifyContent: "center" } as const;

/** What the agent waits for, in the composer's own card: the one place the user always looks. */
function ComposerRequest(props: {
  readonly title: string;
  readonly detail?: string | undefined;
  readonly position?: string | undefined;
  readonly onLater: () => void;
  readonly onDismiss?: (() => void) | undefined;
  readonly dismissDisabled?: boolean;
  readonly children: ReactNode;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { height } = useScreenSize();
  const keyboard = useKeyboardInset();
  const ref = useEntrance({ y: 12, opacity: 0, seconds: 0.3 });
  const maxHeight = Math.max(MIN_HEIGHT, Math.min(height * 0.62, height - keyboard - TOP_RESERVE));
  return (
    <View
      ref={ref}
      layout={{
        maxHeight,
        gap: 8,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 12,
      }}
    >
      <View layout={HEADER}>
        <Text fontSize={13} fontWeight="semibold" color={theme.foreground} numberOfLines={1}>
          {props.title}
        </Text>
        <Text fontSize={13} color={theme.muted} numberOfLines={1} layout={{ flex: 1, minWidth: 0 }}>
          {props.detail ?? ""}
        </Text>
        {props.position ? (
          <Text fontSize={13} color={theme.muted}>
            {props.position}
          </Text>
        ) : null}
        <Pressable
          onPress={props.onLater}
          layout={{ minHeight: 32, justifyContent: "center", paddingHorizontal: 6 }}
        >
          <Text fontSize={14} fontWeight="medium" color={theme.primaryText}>
            {m(msg({ context: "verb, puts a question off" })`Later`)}
          </Text>
        </Pressable>
        {props.onDismiss ? (
          <Pressable
            onPress={props.onDismiss}
            disabled={props.dismissDisabled === true}
            accessibilityTitle={m(msg("Dismiss question without answering"))}
            layout={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="xmark" size={13} color={theme.muted} />
          </Pressable>
        ) : null}
      </View>
      {props.children}
    </View>
  );
}

/** The agent's question, one at a time: picking an option goes on, or answers after the last one. */
export function QuestionRequest(props: {
  readonly threadRef: ScopedThreadRef;
  readonly request: ThreadPendingUserInput;
  readonly canOperate: boolean;
  readonly onStop: (() => void) | null;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { threadRef, request } = props;
  const { questions } = request;
  const drafts = userInputDrafts(useAtomValue(userInputDraftsAtom), threadRef, request);
  const responding = useAtomValue(respondingRequestsAtom)[request.requestId] === true;
  const [index, setIndex] = useState(() => openQuestionByRequest.get(request.requestId) ?? 0);
  const autoAdvance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopAutoAdvance = () => {
    if (autoAdvance.current !== null) clearTimeout(autoAdvance.current);
    autoAdvance.current = null;
  };
  useEffect(
    () => () => {
      if (autoAdvance.current !== null) clearTimeout(autoAdvance.current);
    },
    [],
  );
  const question = questions[index];
  if (question === undefined) return null;
  const canRespond = request.responseCapability !== "not_resumable";
  const disabled = !canRespond || responding || !props.canOperate;
  const draft = drafts[question.id];
  const last = index === questions.length - 1;
  const answered = buildPendingUserInputAnswers(last ? questions : [question], drafts) !== null;
  const goTo = (next: number) => {
    stopAutoAdvance();
    openQuestionByRequest.set(request.requestId, next);
    setIndex(next);
  };
  const advance = () => {
    if (last) void submitUserInput(threadRef, request);
    else goTo(index + 1);
  };
  const select = (value: string) => {
    selectUserInputOption(threadRef, request, question, value);
    stopAutoAdvance();
    if (!question.multiSelect) autoAdvance.current = setTimeout(advance, AUTO_ADVANCE_MS);
  };
  const long = question.question.length > 180 || question.question.trim().includes("\n");
  return (
    <ComposerRequest
      title={m(msg("Needs your answer"))}
      detail={question.header.trim() === question.question.trim() ? undefined : question.header}
      position={questions.length > 1 ? `${index + 1}/${questions.length}` : undefined}
      onLater={() => postponeRequest(request.requestId)}
      onDismiss={request.dismissible ? () => void dismissUserInput(threadRef, request) : undefined}
      dismissDisabled={responding}
    >
      {canRespond ? null : (
        <Text fontSize={14} lineHeight={20} color={theme.muted}>
          {m(NO_LONGER_AVAILABLE)}
        </Text>
      )}
      {/* A new question starts at the top, not where the last one was scrolled to. */}
      <ScrollView
        key={question.id}
        contentInsetAdjustmentBehavior="never"
        isNestedScrollingEnabled
        layout={{ flex: undefined, flexShrink: 1 }}
      >
        <ScrollViewContent layout={{ gap: 8 }}>
          <MessageMarkdown
            threadRef={threadRef}
            text={long ? question.question : `## ${question.question.trim()}`}
          />
          {question.multiSelect ? (
            <Text fontSize={13} color={theme.secondary}>
              {m(msg("Select all that apply"))}
            </Text>
          ) : null}
          {question.options.map((option, optionIndex) => {
            const value = option.value ?? option.label.trim();
            return (
              <OptionTile
                key={value}
                threadRef={threadRef}
                option={option}
                position={optionIndex + 1}
                selected={isPendingUserInputOptionSelected(question, draft, value)}
                disabled={disabled}
                onPress={() => select(value)}
              />
            );
          })}
        </ScrollViewContent>
      </ScrollView>
      {question.allowCustomAnswer === false ? null : (
        <TextInput
          key={question.id}
          multiline
          defaultValue={draft?.customAnswer ?? ""}
          placeholder={
            question.options.length === 0
              ? m(msg("Type your answer"))
              : m(msg("Or type your own answer…"))
          }
          onBeforeTextChange={(edit) => (disabled ? edit.text : edit.proposedText)}
          onTextChanged={(change) => {
            stopAutoAdvance();
            setUserInputCustomAnswer(threadRef, request, question, change.text);
          }}
          layout={{
            minHeight: 46,
            maxHeight: 120,
            height: undefined,
            paddingLeft: 14,
            paddingRight: 14,
            paddingTop: 11,
            paddingBottom: 11,
            borderWidth: 1,
          }}
          style={{
            background: theme.inputBackground,
            cornerRadius: 16,
            borderColor: theme.inputBorder,
          }}
        />
      )}
      <View layout={ACTIONS}>
        {props.onStop ? (
          <View layout={ROUND} style={{ background: theme.dangerBackground, cornerRadius: 22 }}>
            <Icon name="stop.fill" size={13} color={theme.danger} />
            {props.canOperate ? <StopOverlay onStop={props.onStop} /> : null}
          </View>
        ) : null}
        {index > 0 ? (
          <Pressable
            onPress={() => goTo(index - 1)}
            disabled={responding}
            accessibilityTitle={m(msg("Previous question"))}
            layout={ROUND}
            style={{ background: theme.subtle, cornerRadius: 22 }}
          >
            <Icon name="chevron.left" size={15} color={theme.icon} />
          </Pressable>
        ) : null}
        <Text fontSize={13} color={theme.muted} numberOfLines={2} layout={{ flex: 1, minWidth: 0 }}>
          {!props.canOperate
            ? m(msg("This connection cannot submit answers."))
            : question.allowCustomAnswer === false && !answered
              ? m(msg("Choose an option above"))
              : ""}
        </Text>
        <Button
          label={
            last
              ? m(msg({ context: "verb, submits answers" })`Submit`)
              : m(msg({ context: "button that goes to the next question" })`Next`)
          }
          tone={answered ? "primary" : "secondary"}
          disabled={disabled || !answered}
          onPress={() => {
            stopAutoAdvance();
            advance();
          }}
        />
      </View>
    </ComposerRequest>
  );
}

function OptionTile(props: {
  readonly threadRef: ScopedThreadRef;
  readonly option: ThreadUserInputQuestion["options"][number];
  readonly position: number;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { option, selected, disabled } = props;
  const description = option.description === option.label ? undefined : option.description;
  const title = [option.label, description].filter(Boolean).join(", ");
  return (
    <View>
      <View
        layout={{
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 12,
          paddingVertical: 10,
          borderWidth: 2,
        }}
        style={{
          background: selected
            ? colorWithAlpha(theme.primary, 0.18)
            : colorWithAlpha(theme.foreground, 0.07),
          borderColor: selected ? theme.primary : "#00000000",
          cornerRadius: 16,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <View
          layout={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}
          style={{
            background: selected ? theme.primary : colorWithAlpha(theme.foreground, 0.1),
            cornerRadius: 9,
          }}
        >
          {selected ? (
            <Icon name="checkmark" size={14} color={theme.primaryForeground} />
          ) : (
            <Text fontSize={13} fontWeight="semibold" color={theme.secondary}>
              {String(props.position)}
            </Text>
          )}
        </View>
        <View layout={{ flex: 1, gap: 2 }}>
          <Text fontSize={16} fontWeight="medium" color={theme.foreground} numberOfLines={0}>
            {option.label}
          </Text>
          {description ? (
            <Text fontSize={14} lineHeight={19} color={theme.secondary} numberOfLines={0}>
              {description}
            </Text>
          ) : null}
        </View>
        {disabled ? null : (
          <MenuOverlay
            items={[]}
            onSelect={NOOP_SELECT}
            accessibilityTitle={
              selected ? m(msg`${{ title }} (selected)`) : m(msg`${{ title }} (not selected)`)
            }
            onPress={props.onPress}
          />
        )}
      </View>
      {option.preview ? (
        <View layout={{ paddingHorizontal: 14, paddingVertical: 8 }}>
          <MessageMarkdown threadRef={props.threadRef} text={option.preview} />
        </View>
      ) : null}
    </View>
  );
}

/** An approval in the composer, asked the way a question is. */
export function ApprovalRequest(props: {
  readonly threadRef: ScopedThreadRef;
  readonly approval: ThreadPendingApproval;
  /** Approvals that wait, this one included. */
  readonly count: number;
  readonly canOperate: boolean;
}) {
  const m = useMessages();
  const { approval } = props;
  return (
    <ComposerRequest
      title={m(approvalLabel(approval))}
      detail={approval.appName}
      position={props.count > 1 ? `1/${props.count}` : undefined}
      onLater={() => postponeRequest(approval.requestId)}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        isNestedScrollingEnabled
        layout={{ flex: undefined, flexShrink: 1 }}
      >
        <ScrollViewContent layout={{ gap: 8 }}>
          <ApprovalDetails approval={approval} asks />
        </ScrollViewContent>
      </ScrollView>
      <ApprovalActions
        environmentId={props.threadRef.environmentId}
        approval={approval}
        canOperate={props.canOperate}
        onRespond={(decision) =>
          void respondToApproval(props.threadRef, approval.requestId, decision)
        }
      />
    </ComposerRequest>
  );
}

/** The reminder that stays above the composer after "Later", until the request is answered. */
export function PostponedRequest(props: {
  readonly request: ThreadPendingUserInput | ThreadPendingApproval;
}) {
  const theme = useTheme();
  const m = useMessages();
  const ref = useEntrance({ scale: 0.75, opacity: 0, seconds: 0.24 });
  const { request } = props;
  const text =
    "questions" in request ? (request.questions[0]?.question ?? "") : m(approvalLabel(request));
  return (
    <View ref={ref} layout={{ alignItems: "center" }}>
      <Pressable
        onPress={() => resumeRequest(request.requestId)}
        accessibilityTitle={m(msg`Needs your answer: ${{ question: text }}`)}
        layout={{
          height: 38,
          maxWidth: "100%",
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingLeft: 12,
          paddingRight: 16,
        }}
        style={{ background: theme.primary, cornerRadius: 19 }}
      >
        <Icon name="questionmark.bubble" size={16} color={theme.primaryForeground} />
        <Text
          fontSize={14}
          fontWeight="semibold"
          color={theme.primaryForeground}
          numberOfLines={1}
          layout={{ flexShrink: 0 }}
        >
          {m(msg("Needs your answer"))}
        </Text>
        <Text
          fontSize={14}
          color={theme.primaryForeground}
          numberOfLines={1}
          layout={{ flexShrink: 1, minWidth: 0 }}
          style={{ opacity: 0.85 }}
        >
          {text}
        </Text>
      </Pressable>
    </View>
  );
}
