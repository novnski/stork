import {
  chatHeaderStatus,
  type ChatHeaderStatus,
} from "@novnski/client-runtime/state/chat-header-status";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { useMessages } from "gt-react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { useQuietThreadShell } from "~/state/entities";

const TONES: Record<ChatHeaderStatus["tone"], string> = {
  live: "text-primary",
  attention: "text-warning-foreground",
  problem: "text-destructive-foreground",
  quiet: "text-muted-foreground",
};

/** The line under a chat's name: what its agent is doing, or when it last did something. */
export function ConversationStatus(props: {
  readonly threadRef: ScopedThreadRef;
  readonly className?: string;
}) {
  const m = useMessages();
  const nowMinute = useNowMinute();
  const shell = useQuietThreadShell(props.threadRef);
  if (shell === null) return null;
  const { tone, label } = chatHeaderStatus(shell, m, Date.parse(`${nowMinute}:00.000Z`));
  return (
    <span
      data-conversation-status={tone}
      className={cn("truncate font-normal", TONES[tone], props.className)}
    >
      {label}
    </span>
  );
}
