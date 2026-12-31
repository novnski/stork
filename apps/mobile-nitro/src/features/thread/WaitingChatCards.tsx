import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@novnski/client-runtime/errors";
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
import { flattenThemeColor } from "@novnski/shared/mobileTheme";
import { msg } from "gt-i18n";
import { useState } from "react";
import { Platform } from "nitro-ui-core";
import { ScrollView, ScrollViewContent, Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { activeNavigationRouteAtom, openAppLink } from "../../navigation/rootNavigation.ts";
import { useEnvironmentScope } from "../../state/server.ts";
import {
  answerUserInput,
  postponedRequestIdsAtom,
  respondingRequestsAtom,
  respondToApproval,
} from "../../state/threadRequests.ts";
import { waitingChatsAtom } from "../../state/threads.ts";
import { Button } from "../../ui/Button.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { useEntrance } from "../../ui/motion.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useSafeArea } from "../../ui/safeArea.ts";
import { useTheme } from "../../ui/theme.ts";
import { useScreenSize } from "./embedWidth.ts";
import { ApprovalActions, ApprovalDetails, approvalLabel } from "./RequestCards.tsx";

const MAX_CARDS = 2;
const MAX_WIDTH = 400;
const MARGIN = 12;
// The bar is native chrome over the screens; the root these cards live in only knows the status bar.
const NAVIGATION_BAR_HEIGHT = Platform.OS === "android" ? 56 : 44;
// Longer labels need the full width of a phone's card.
const SHORT_LABEL_LENGTH = 13;
// What was already waiting when the app opened is in the list; only new requests interrupt.
const openedAtMs = Date.now();

const requestOf = ({ request }: WaitingChat) =>
  request.kind === "question" ? request.question : request.approval;

/** Lets the user answer a chat that waits for them without leaving the screen they are on. */
export function WaitingChatCards() {
  const chats = useAtomValue(waitingChatsAtom);
  const postponed = useAtomValue(postponedRequestIdsAtom);
  const openThread = useAtomValue(activeNavigationRouteAtom, (route) => route.threadRef);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const shown = chats.filter((chat) => {
    const { requestId, createdAt } = requestOf(chat);
    return (
      Date.parse(createdAt) >= openedAtMs &&
      !closed.has(requestId) &&
      !postponed.has(requestId) &&
      !(openThread && threadKey(openThread) === threadKey(chat.thread))
    );
  });
  if (shown.length === 0) return null;
  return (
    <CardColumn>
      {shown.slice(0, MAX_CARDS).map((chat) => (
        <WaitingChatCard
          key={requestOf(chat).requestId}
          chat={chat}
          onClose={() => setClosed((current) => new Set(current).add(requestOf(chat).requestId))}
        />
      ))}
    </CardColumn>
  );
}

/** Apart from the cards, so an app without waiting chats does not follow the screen's size. */
function CardColumn(props: { readonly children: React.ReactNode }) {
  const insets = useSafeArea("top", "left", "right");
  const { width } = useScreenSize();
  const available = width - insets.left - insets.right - 2 * MARGIN;
  return (
    <View
      layout={{
        position: "absolute",
        top: insets.top + NAVIGATION_BAR_HEIGHT + 8,
        right: insets.right + MARGIN,
        width: Math.max(0, Math.min(MAX_WIDTH, available)),
        gap: 8,
      }}
    >
      {props.children}
    </View>
  );
}

function WaitingChatCard(props: { readonly chat: WaitingChat; readonly onClose: () => void }) {
  const theme = useTheme();
  const m = useMessages();
  const { chat, onClose } = props;
  const { thread, title, request } = chat;
  const { requestId } = requestOf(chat);
  const ref = useEntrance({ y: -16, opacity: 0, seconds: 0.32 });
  const canOperate = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const answering = useAtomValue(
    respondingRequestsAtom,
    (responding) => responding[requestId] === true,
  );
  const [error, setError] = useState<unknown>(null);
  const track = async (sent: ReturnType<typeof answerUserInput | typeof respondToApproval>) => {
    setError(null);
    const result = await sent;
    if (result?._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      setError(squashAtomCommandFailure(result));
    }
  };
  const openChat = () => openAppLink({ kind: "thread", ...thread });
  const options = request.kind === "question" ? quickAnswerOptions(request.question) : null;
  const sideBySide = options?.every(({ label }) => label.length <= SHORT_LABEL_LENGTH) === true;
  return (
    <View
      ref={ref}
      layout={{ gap: 10, padding: 12, borderWidth: 1 }}
      style={{
        background: flattenThemeColor(theme.sheet, theme.screen),
        borderColor: theme.border,
        cornerRadius: 20,
        boxShadow: [{ offsetX: 0, offsetY: 6, blurRadius: 28, color: theme.composerShadow }],
      }}
    >
      <View layout={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <Pressable
          onPress={openChat}
          accessibilityTitle={m(msg`${{ title }} needs your answer`)}
          layout={{ flex: 1, minWidth: 0, gap: 3, paddingLeft: 2 }}
        >
          <Text fontSize={13} color={theme.muted} numberOfLines={1}>
            {m(msg`${{ title }} asks`)}
          </Text>
          <Text fontSize={16} fontWeight="medium" color={theme.foreground} numberOfLines={4}>
            {request.kind === "question"
              ? (waitingChatText(chat) ?? "")
              : m(approvalLabel(request.approval))}
          </Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          accessibilityTitle={m(msg("Close"))}
          layout={{
            width: 36,
            height: 36,
            marginTop: -6,
            marginRight: -6,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="xmark" size={13} color={theme.muted} />
        </Pressable>
      </View>
      {request.kind === "approval" ? (
        <>
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            isNestedScrollingEnabled
            layout={{ flex: undefined, maxHeight: 190 }}
          >
            <ScrollViewContent layout={{ gap: 8 }}>
              <ApprovalDetails approval={request.approval} asks />
            </ScrollViewContent>
          </ScrollView>
          <ApprovalActions
            environmentId={thread.environmentId}
            approval={request.approval}
            canOperate={canOperate}
            onRespond={(decision) => void track(respondToApproval(thread, requestId, decision))}
          />
        </>
      ) : options === null ? (
        <Button label={m(msg("Open chat to answer"))} onPress={openChat} fullWidth />
      ) : (
        <View layout={sideBySide ? { flexDirection: "row", flexWrap: "wrap", gap: 8 } : { gap: 8 }}>
          {options.map(({ value, label, answers }) => (
            <View key={value} layout={sideBySide ? { flexGrow: 1, width: "48%" } : {}}>
              <Button
                label={label}
                disabled={!canOperate || answering || answers === null}
                onPress={() => {
                  if (answers) void track(answerUserInput(thread, request.question, answers));
                }}
                fullWidth
              />
            </View>
          ))}
        </View>
      )}
      {error === null ? null : (
        <Text fontSize={13} color={theme.danger}>
          {thrownErrorMessage(error, m) ?? m(msg("Could not send your answer."))}
        </Text>
      )}
    </View>
  );
}
