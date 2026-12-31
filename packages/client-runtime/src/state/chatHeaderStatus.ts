import { msg, part, select, type M, type Msg } from "gt-i18n";

import { formatRelativeTimeSentence, type RelativeTimeSentence } from "../relativeTime.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { resolveThreadActivityTimestamp } from "./threadSort.ts";
import { resolveThreadListStatus, type ThreadListStatus } from "./threadStatus.ts";

const activeAgo: RelativeTimeSentence = ({ unit, count }) =>
  msg({ context: "under the chat's name, when it last did something" })`active ${select(
    { unit },
    {
      now: "just now",
      minutes: part`${{ count }}m ago`,
      hours: part`${{ count }}h ago`,
      other: part`${{ count }}d ago`,
    },
  )}`;

export const CHAT_TYPING_LABEL = msg({
  context: "under the chat's name, the agent is working on a reply",
})`typing…`;

const CHAT_STATUS_LABELS = {
  working: CHAT_TYPING_LABEL,
  preparing: msg({
    context: "under the chat's name, its workspace is being set up",
  })`getting ready…`,
  waiting: msg({ context: "under the chat's name, the agent waits for other work" })`waiting…`,
  approval: msg({ context: "under the chat's name, the agent asked something" })`needs your answer`,
  input: msg({ context: "under the chat's name, the agent asked something" })`needs your answer`,
  request: msg({ context: "under the chat's name, the agent asked something" })`needs your answer`,
  action: msg({
    context: "under the chat's name, the agent waits until the user does something elsewhere",
  })`needs you`,
  failed: msg({ context: "under the chat's name, the last turn failed" })`couldn't finish`,
  limited: msg({ context: "under the chat's name" })`usage limit reached`,
  connecting: msg({ context: "under the chat's name" })`connecting…`,
  reconnecting: msg({ context: "under the chat's name" })`reconnecting…`,
  offline: msg({ context: "under the chat's name" })`offline`,
} satisfies Record<Exclude<ThreadListStatus, "ready">, string | Msg>;

export interface ChatHeaderStatus {
  readonly tone: "live" | "attention" | "problem" | "quiet";
  readonly label: string;
}

/** `chatHeaderStatus` for a screen of its own, where a side chat has to say that it is one. */
export function chatScreenStatus(
  thread: EnvironmentThreadShell,
  resolve: M,
  nowMs: number,
): ChatHeaderStatus {
  const status = chatHeaderStatus(thread, resolve, nowMs);
  if (thread.source.lineage.sideChat !== true) return status;
  return {
    ...status,
    label: [resolve(msg("Side chat")), status.label].filter(Boolean).join(" · "),
  };
}

/** The line under a chat's name: what its agent is doing, or when it last did something. */
export function chatHeaderStatus(
  thread: EnvironmentThreadShell,
  resolve: M,
  nowMs: number,
): ChatHeaderStatus {
  const status = resolveThreadListStatus(thread);
  if (status === "ready") {
    const at = resolveThreadActivityTimestamp(thread);
    return {
      tone: "quiet",
      label: at === null ? "" : formatRelativeTimeSentence(at, activeAgo, resolve, nowMs),
    };
  }
  const label = resolve(CHAT_STATUS_LABELS[status]);
  switch (status) {
    case "working":
    case "preparing":
      return { tone: "live", label };
    case "approval":
    case "input":
    case "request":
    case "action":
      return { tone: "attention", label };
    case "failed":
    case "limited":
      return { tone: "problem", label };
    default:
      return { tone: "quiet", label };
  }
}
