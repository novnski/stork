import { useAtomValue } from "@effect/atom-react";
import { chatRowMark, type SidebarStatus } from "@novnski/client-runtime/sidebar-status";
import { CHAT_TYPING_LABEL } from "@novnski/client-runtime/state/chat-header-status";
import * as Atom from "effect/reactivity/Atom";
import { T, useMessages } from "gt-react";
import type { ReactNode } from "react";
import { threadKey } from "@novnski/client-runtime/state/entities";
import type { ScopedThreadRef } from "@novnski/contracts/environment";

import { cn } from "~/lib/utils";
import { waitingTextAtom } from "~/state/threads";
import { textDirection } from "~/textDirection";
import { useClientSettings } from "../../hooks/useSettings";
import { TypingDots } from "../TypingDots";

const NOTHING_ASKED = Atom.make<string | null>(null);

export const useChatRowMark = (status: SidebarStatus | null) =>
  useClientSettings((settings) => chatRowMark(status, settings));

/** A chat's face in the list: the agent it is with. */
export function ChatRowAvatar(props: {
  readonly children: ReactNode;
  /** The status, when the user moved it onto the icon. */
  readonly status: ReactNode;
}) {
  return (
    <span aria-hidden className="relative flex h-9 w-7 shrink-0 items-center justify-center">
      {props.children}
      {props.status ? (
        <span
          data-sidebar-status-on-icon
          className="absolute -right-1 -bottom-1 flex rounded-full bg-sidebar ring-1 ring-sidebar"
        >
          {props.status}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The two lines under a chat's title. They keep their height whatever they hold, so a status that
 * comes or goes never moves the list.
 */
export function ChatRowPreview(props: {
  readonly threadRef: ScopedThreadRef;
  readonly mark: ReturnType<typeof useChatRowMark>;
  readonly text: string | null;
  readonly fallback: ReactNode;
  readonly badge: ReactNode;
}) {
  const m = useMessages();
  const { mark } = props;
  const asked = useAtomValue(
    mark === "question" ? waitingTextAtom(threadKey(props.threadRef)) : NOTHING_ASKED,
  );
  const text = asked ?? props.text;
  const typing = mark === "typing";
  return (
    <div
      className={cn(
        "flex h-9 min-w-0 items-end gap-2 text-chrome leading-4.5",
        mark === "question" ? "text-sidebar-foreground" : "text-sidebar-muted-foreground",
      )}
    >
      <div className="h-full min-w-0 flex-1">
        {typing ? (
          <span className="flex items-center gap-1.5 text-primary">
            <TypingDots small />
            <span className="truncate">{m(CHAT_TYPING_LABEL)}</span>
          </span>
        ) : null}
        {text ? (
          <span
            dir={textDirection(text)}
            className={cn("[overflow-wrap:anywhere]", typing ? "block truncate" : "line-clamp-2")}
          >
            {text}
          </span>
        ) : typing ? null : (
          props.fallback
        )}
      </div>
      {mark === "question" ? (
        <span
          data-chat-row-mark="question"
          className="mb-px flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
          aria-hidden
        >
          ?
        </span>
      ) : mark === "unread" ? (
        <span
          data-chat-row-mark="unread"
          className="mb-1 size-2.5 shrink-0 rounded-full bg-primary"
        >
          <span className="sr-only">
            <T>Unread</T>
          </span>
        </span>
      ) : mark === "badge" ? (
        <span className="flex h-4.5 shrink-0 items-center">{props.badge}</span>
      ) : null}
    </div>
  );
}
