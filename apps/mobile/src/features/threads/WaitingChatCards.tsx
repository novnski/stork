import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@novnski/client-runtime/clock";
import { errorDisplayMessage } from "@novnski/client-runtime/errors";
import { threadKey } from "@novnski/client-runtime/state/entities";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@novnski/client-runtime/state/runtime";
import {
  quickAnswerOptions,
  waitingChatText,
  type WaitingChat,
} from "@novnski/client-runtime/state/waiting-chats";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { textDirection } from "@novnski/shared/textDirection";
import { T, useGT, useMessages, Var } from "gt-react-native";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from "react-native-reanimated";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { useBarInset } from "../../components/ui/useBarInset";
import { cn } from "../../lib/cn";
import { rootNavigationRef, whenRootNavigationReady } from "../../lib/rootNavigation";
import { postponedRequestIdsAtom } from "../../state/postponed-requests";
import { useEnvironmentScope } from "../../state/session";
import {
  onScreenThreadKeysAtom,
  startOpeningEnvironmentThread,
  threadEnvironment,
  waitingChatsAtom,
} from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { setAgentNotificationThreadsAsked } from "../agent-awareness/notificationNavigation";
import { selectWorkspaceDetail } from "../layout/workspace/workspace-detail-selection";
import { ApprovalActions, approvalLabel, ApprovalRequestDetails } from "./PendingApprovalCard";

const MAX_CARDS = 2;
const CARD_WIDTH = 360;
const SHORT_LABEL_LENGTH = 20;
const CARD_ENTERING = FadeInUp.duration(300).reduceMotion(ReduceMotion.System);
const CARD_EXITING = FadeOutUp.duration(150).reduceMotion(ReduceMotion.System);
// What was already waiting when the app opened is in the list; only new requests interrupt.
const openedAtMs = Date.now();

const requestOf = ({ request }: WaitingChat) =>
  request.kind === "question" ? request.question : request.approval;

function openChat({ environmentId, threadId }: ScopedThreadRef) {
  startOpeningEnvironmentThread(environmentId, threadId);
  whenRootNavigationReady(() =>
    rootNavigationRef.dispatch({
      target: rootNavigationRef.getRootState()?.key,
      ...selectWorkspaceDetail({ name: "Thread", params: { environmentId, threadId } }),
    }),
  );
}

/** Lets the user answer a chat that waits for them without leaving the screen they are on. */
export function WaitingChatCards() {
  const gt = useGT();
  const chats = useAtomValue(waitingChatsAtom);
  const postponed = useAtomValue(postponedRequestIdsAtom);
  const onScreen = useAtomValue(onScreenThreadKeysAtom);
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const top = useBarInset() + 8;
  const wide = useWindowDimensions().width >= CARD_WIDTH * 1.7;
  const shown = chats
    .filter((chat) => {
      const { requestId, createdAt } = requestOf(chat);
      return (
        Date.parse(createdAt) >= toServerClock(chat.thread.environmentId, openedAtMs) &&
        !closed.has(requestId) &&
        !postponed.has(requestId) &&
        !onScreen.has(threadKey(chat.thread))
      );
    })
    .slice(0, MAX_CARDS);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- tells the notification handler, which runs outside React, which chats a card already asks for
  useEffect(() => setAgentNotificationThreadsAsked(shown.map((chat) => chat.thread)), [shown]);
  if (shown.length === 0) return null;
  return (
    <View
      role="region"
      aria-label={gt`Chats waiting for your answer`}
      pointerEvents="box-none"
      className={cn("absolute right-3 gap-2", !wide && "left-3")}
      style={{ top, ...(wide ? { width: CARD_WIDTH } : {}) }}
    >
      {shown.map((chat) => (
        <WaitingChatCard
          key={requestOf(chat).requestId}
          chat={chat}
          onClose={() => setClosed((current) => new Set(current).add(requestOf(chat).requestId))}
        />
      ))}
    </View>
  );
}

function WaitingChatCard(props: { readonly chat: WaitingChat; readonly onClose: () => void }) {
  const { chat, onClose } = props;
  const { thread, title, request } = chat;
  const gt = useGT();
  const m = useMessages();
  const canOperate = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const { respondToQuestion, respondToApproval, answering, error } = useWaitingChatAnswer(thread);
  const text =
    request.kind === "question" ? waitingChatText(chat) : m(approvalLabel(request.approval));
  const direction = textDirection(text ?? "");
  const options = request.kind === "question" ? quickAnswerOptions(request.question) : null;
  const sideBySide = options?.every(({ label }) => label.length <= SHORT_LABEL_LENGTH) === true;
  const announcement = gt`${{ title }} needs your answer`;
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- speaks the card that slid in through the platform screen reader
  useEffect(() => AccessibilityInfo.announceForAccessibility(announcement), [announcement]);
  return (
    <Animated.View
      entering={CARD_ENTERING}
      exiting={CARD_EXITING}
      className="gap-2.5 rounded-3xl border border-border bg-card-alt p-3.5 shadow-[0_6px_28px] shadow-adaptive-black-a15-a35"
    >
      <View className="flex-row items-start gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={announcement}
          onPress={() => openChat(thread)}
          className="min-w-0 flex-1 gap-0.5 active:opacity-70"
        >
          <Text className="text-xs text-foreground-muted" numberOfLines={1}>
            <T>
              <Var>{title}</Var> asks
            </T>
          </Text>
          <Text
            className="font-acvila-medium text-base"
            style={direction ? { writingDirection: direction } : undefined}
            numberOfLines={4}
          >
            {text}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={gt`Close`}
          hitSlop={8}
          onPress={onClose}
          className="-mr-1 -mt-1 size-9 items-center justify-center rounded-full active:opacity-60"
        >
          <SymbolView
            name="xmark"
            size={13}
            tintColorClassName="accent-icon-muted"
            type="monochrome"
          />
        </Pressable>
      </View>
      {request.kind === "approval" ? (
        <>
          <ScrollView className="max-h-48 grow-0" bounces={false}>
            <ApprovalRequestDetails approval={request.approval} />
          </ScrollView>
          <ApprovalActions
            environmentId={thread.environmentId}
            canOperateThread={canOperate}
            approval={request.approval}
            responding={answering}
            onRespond={respondToApproval}
          />
        </>
      ) : options ? (
        <View className="flex-row flex-wrap gap-2">
          {options.map(({ value, label, answers }) => (
            <AnswerButton
              key={value}
              label={label}
              className={sideBySide ? "basis-[45%] grow" : "w-full"}
              disabled={!canOperate || answering || answers === null}
              onPress={() => answers && void respondToQuestion(request.question.requestId, answers)}
            />
          ))}
        </View>
      ) : (
        <AnswerButton
          label={<T>Open chat to answer</T>}
          className="w-full"
          disabled={false}
          onPress={() => openChat(thread)}
        />
      )}
      {error === null ? null : (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="text-xs text-danger-foreground"
        >
          {errorDisplayMessage(error, m) ?? gt`Could not send your answer.`}
        </Text>
      )}
    </Animated.View>
  );
}

function AnswerButton(props: {
  readonly label: React.ReactNode;
  readonly className: string;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      className={cn(
        "min-h-11 items-center justify-center rounded-2xl bg-secondary px-3 py-2 active:opacity-70 android:min-h-12",
        props.disabled && "opacity-50",
        props.className,
      )}
    >
      <Text className="text-center font-acvila-medium text-sm text-secondary-foreground">
        {props.label}
      </Text>
    </Pressable>
  );
}

function useWaitingChatAnswer({ environmentId, threadId }: ScopedThreadRef) {
  const answerQuestion = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const answerApproval = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const [state, setState] = useState<{ readonly answering: boolean; readonly error: unknown }>({
    answering: false,
    error: null,
  });
  const track = async <Result extends Awaited<ReturnType<typeof answerQuestion>>>(
    send: Promise<Result>,
  ) => {
    setState({ answering: true, error: null });
    const result = await send;
    const failed = result._tag === "Failure" && !isAtomCommandInterrupted(result);
    setState({ answering: false, error: failed ? squashAtomCommandFailure(result) : null });
    return result;
  };
  type Answer = Parameters<typeof answerQuestion>[0]["input"];
  type Decision = Parameters<typeof answerApproval>[0]["input"];
  return {
    ...state,
    respondToQuestion: (requestId: Answer["requestId"], answers: Answer["answers"]) =>
      track(answerQuestion({ environmentId, input: { threadId, requestId, answers } })),
    respondToApproval: (requestId: Decision["requestId"], decision: Decision["decision"]) =>
      track(answerApproval({ environmentId, input: { threadId, requestId, decision } })),
  };
}
