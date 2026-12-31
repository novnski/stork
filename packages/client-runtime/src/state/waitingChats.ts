import type { ScopedThreadRef } from "@novnski/contracts/environment";
import * as DateTime from "effect/DateTime";
import * as Equal from "effect/Equal";
import * as Atom from "effect/reactivity/Atom";

import { messagePreviewLine } from "../work-log/presentation.ts";
import { parseThreadKey, threadKey } from "./entities.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { buildPendingUserInputAnswers } from "./pendingUserInput.ts";
import type {
  PendingThreadRequests,
  ThreadPendingApproval,
  ThreadPendingUserInput,
} from "./threadRequests.ts";
import { isShownUnderParent } from "./threadShell.ts";
import { resolveThreadListStatus } from "./threadStatus.ts";

/** Reading what a chat asks needs its detail, so only the newest few are read at once. */
const MAX_WAITING_CHATS = 5;

export interface WaitingChat {
  readonly thread: ScopedThreadRef;
  readonly title: string;
  readonly request:
    | { readonly kind: "question"; readonly question: ThreadPendingUserInput }
    | { readonly kind: "approval"; readonly approval: ThreadPendingApproval };
}

/** The chats that wait for the user, newest request first, with what each one asks. */
export function createWaitingChatsAtom(input: {
  readonly visibleThreadShellsAtom: Atom.Atom<ReadonlyArray<EnvironmentThreadShell>>;
  readonly delegatedUnderParentAtom: Atom.Atom<ReadonlySet<string>>;
  readonly pendingRequestsAtom: (ref: ScopedThreadRef) => Atom.Atom<PendingThreadRequests | null>;
}) {
  const waitingShellsAtom = Atom.make((get) => {
    const delegatedUnderParent = get(input.delegatedUnderParentAtom);
    return get(input.visibleThreadShellsAtom)
      .flatMap((shell) => {
        const request = shell.source.pendingRuntimeRequest;
        if (!request) return [];
        const status = resolveThreadListStatus(shell);
        if (status !== "input" && status !== "approval") return [];
        const thread = { environmentId: shell.environmentId, threadId: shell.id };
        // A subagent asks through its parent, which shows the request itself.
        if (isShownUnderParent(thread, shell.source.lineage, delegatedUnderParent)) return [];
        return [
          {
            key: threadKey(thread),
            title: shell.title,
            createdAtMs: DateTime.toEpochMillis(request.createdAt),
          },
        ];
      })
      .sort((left, right) => right.createdAtMs - left.createdAtMs)
      .slice(0, MAX_WAITING_CHATS);
  }).pipe(Atom.withEquality(Equal.equals), Atom.withLabel("waiting-chat-shells"));

  const waitingChatsAtom = Atom.make((get): ReadonlyArray<WaitingChat> =>
    get(waitingShellsAtom).flatMap(({ key, title }): WaitingChat[] => {
      const thread = parseThreadKey(key);
      const requests = get(input.pendingRequestsAtom(thread));
      const question = requests?.userInputs[0];
      if (question) return [{ thread, title, request: { kind: "question", question } }];
      const approval = requests?.approvals[0];
      return approval ? [{ thread, title, request: { kind: "approval", approval } }] : [];
    }),
  ).pipe(Atom.withLabel("waiting-chats"));

  return {
    waitingChatsAtom,
    /** What one chat asks, in a line; null when it asks nothing or is not among the newest. */
    waitingTextAtom: Atom.family((key: string) =>
      Atom.make((get) => {
        const chat = get(waitingChatsAtom).find((entry) => threadKey(entry.thread) === key);
        return chat ? waitingChatText(chat) : null;
      }).pipe(Atom.withLabel(`waiting-chat-text:${key}`)),
    ),
  };
}

export function waitingChatText({ request }: WaitingChat): string | null {
  const text =
    request.kind === "question"
      ? messagePreviewLine(request.question.questions[0]?.question ?? "")
      : (request.approval.detail ?? "").replace(/\s+/gu, " ").trim();
  return text === "" ? null : text;
}

/** The options a card can offer as buttons, or null when answering takes the whole chat. */
export function quickAnswerOptions(question: ThreadPendingUserInput) {
  const [only, ...others] = question.questions;
  if (
    !only ||
    others.length > 0 ||
    only.multiSelect ||
    only.options.length === 0 ||
    only.options.length > 4 ||
    question.responseCapability === "not_resumable"
  ) {
    return null;
  }
  return only.options.map((option) => {
    const value = option.value ?? option.label;
    return {
      value,
      label: option.label,
      answers: buildPendingUserInputAnswers(question.questions, {
        [only.id]: { customAnswer: "", selectedOptionValues: [value] },
      }),
    };
  });
}
