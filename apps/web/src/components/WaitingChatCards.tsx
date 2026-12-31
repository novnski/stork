import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@novnski/client-runtime/clock";
import { threadKey } from "@novnski/client-runtime/state/entities";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@novnski/client-runtime/state/runtime";
import { thrownErrorMessage } from "@novnski/client-runtime/errors";
import {
  quickAnswerOptions,
  waitingChatText,
  type WaitingChat,
} from "@novnski/client-runtime/state/waiting-chats";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { XIcon } from "@novnski/icons";
import { useNavigate, useParams } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";

import { cn } from "~/lib/utils";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment, waitingChatsAtom } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { textDirection } from "~/textDirection";
import { isThreadPoppedOut } from "~/threadPopoutStore";
import { buildThreadRouteParams, resolveThreadRouteRef } from "~/threadRoutes";
import { ComposerPendingApprovalActions } from "./chat/ComposerPendingApprovalActions";
import { usePostponedRequestIds } from "./chat/postponedRequests";
import { ApprovalRequestDetails, approvalLabel } from "./chat/TimelinePendingApprovalRow";
import { Button } from "./ui/button";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

const MAX_CARDS = 2;
// What was already waiting when the app opened is in the list; only new requests interrupt.
const openedAtMs = Date.now();

const requestOf = ({ request }: WaitingChat) =>
  request.kind === "question" ? request.question : request.approval;

/** Lets the user answer a chat that waits for them without leaving the one they are reading. */
export function WaitingChatCards() {
  const gt = useGT();
  const chats = useAtomValue(waitingChatsAtom);
  const postponed = usePostponedRequestIds();
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const openThread = resolveThreadRouteRef(useParams({ strict: false }));
  const shown = chats.filter((chat) => {
    const { requestId, createdAt } = requestOf(chat);
    return (
      Date.parse(createdAt) >= toServerClock(chat.thread.environmentId, openedAtMs) &&
      !closed.has(requestId) &&
      !postponed.has(requestId) &&
      !(openThread && threadKey(openThread) === threadKey(chat.thread)) &&
      !isThreadPoppedOut(chat.thread)
    );
  });
  if (shown.length === 0) return null;
  return (
    <div
      role="region"
      aria-label={gt`Chats waiting for your answer`}
      className="pointer-events-none fixed end-3 top-[calc(var(--workspace-topbar-height)+0.75rem)] z-40 flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-2"
    >
      {shown.slice(0, MAX_CARDS).map((chat) => (
        <WaitingChatCard
          key={requestOf(chat).requestId}
          chat={chat}
          onClose={() => setClosed((current) => new Set(current).add(requestOf(chat).requestId))}
        />
      ))}
    </div>
  );
}

function WaitingChatCard(props: { readonly chat: WaitingChat; readonly onClose: () => void }) {
  const { chat, onClose } = props;
  const { thread, title, request } = chat;
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const canOperate = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const { answer, answering, error } = useWaitingChatAnswer(thread);
  const text = waitingChatText(chat);
  const openChat = () =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
  const options = request.kind === "question" ? quickAnswerOptions(request.question) : null;
  return (
    <section
      aria-label={gt`${{ title }} needs your answer`}
      data-waiting-chat-card=""
      className="pointer-events-auto flex flex-col gap-2.5 rounded-2xl border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg transition-[opacity,translate] duration-300 ease-out starting:opacity-0 motion-safe:starting:-translate-y-3"
    >
      <div className="flex min-w-0 items-start gap-2">
        <div className="min-w-0 flex-1 px-0.5">
          <button
            type="button"
            onClick={openChat}
            className="block max-w-full cursor-pointer truncate rounded-sm text-start text-chrome text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <T>
              <Var>{title}</Var> asks
            </T>
          </button>
          <p
            className="line-clamp-4 font-medium wrap-anywhere text-foreground"
            dir={textDirection(text ?? "")}
          >
            {request.kind === "question" ? text : m(approvalLabel(request.approval))}
          </p>
        </div>
        <SharedTooltipTrigger
          label={gt`Close`}
          render={
            <button
              type="button"
              aria-label={gt`Close`}
              onClick={onClose}
              className="-me-1 -mt-1 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            />
          }
        >
          <XIcon className="size-3.5" aria-hidden />
        </SharedTooltipTrigger>
      </div>
      {request.kind === "approval" ? (
        <>
          <div className="flex max-h-48 flex-col gap-2 overflow-y-auto text-xs">
            <ApprovalRequestDetails approval={request.approval} checkout={undefined} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <ComposerPendingApprovalActions
              large
              environmentId={thread.environmentId}
              requestId={request.approval.requestId}
              disabled={!canOperate}
              isResponding={answering}
              canRespond={request.approval.responseCapability === "live"}
              options={request.approval.options}
              onRespondToApproval={answer.approval}
            />
          </div>
        </>
      ) : (
        <div
          className={cn(
            "grid gap-1.5",
            options?.every(({ label }) => label.length <= 22) && "grid-cols-2",
          )}
        >
          {options?.map(({ value, label, answers }) => (
            <Button
              key={value}
              size="multiline"
              variant="secondary"
              disabled={!canOperate || answering || answers === null}
              onClick={() => answers && answer.question(request.question.requestId, answers)}
            >
              {label}
            </Button>
          )) ?? (
            <Button size="multiline" variant="secondary" onClick={openChat}>
              <T>Open chat to answer</T>
            </Button>
          )}
        </div>
      )}
      {error === null ? null : (
        <p role="alert" className="px-0.5 text-xs text-destructive-foreground">
          {thrownErrorMessage(error, m) ?? gt`Could not send your answer.`}
        </p>
      )}
    </section>
  );
}

function useWaitingChatAnswer({ environmentId, threadId }: ScopedThreadRef) {
  const respondToQuestion = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const respondToApproval = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const [state, setState] = useState<{ readonly answering: boolean; readonly error: unknown }>({
    answering: false,
    error: null,
  });
  const track = async <Result extends Awaited<ReturnType<typeof respondToQuestion>>>(
    send: Promise<Result>,
  ) => {
    setState({ answering: true, error: null });
    const result = await send;
    const failed = result._tag === "Failure" && !isAtomCommandInterrupted(result);
    setState({ answering: false, error: failed ? squashAtomCommandFailure(result) : null });
    return result;
  };
  return {
    ...state,
    answer: {
      question: (
        requestId: Parameters<typeof respondToQuestion>[0]["input"]["requestId"],
        answers: Parameters<typeof respondToQuestion>[0]["input"]["answers"],
      ) =>
        void track(respondToQuestion({ environmentId, input: { threadId, requestId, answers } })),
      approval: (
        requestId: Parameters<typeof respondToApproval>[0]["input"]["requestId"],
        decision: Parameters<typeof respondToApproval>[0]["input"]["decision"],
      ) => track(respondToApproval({ environmentId, input: { threadId, requestId, decision } })),
    },
  };
}
