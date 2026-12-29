import mountains from "@novnski/client-runtime/agent-avatars/mountains.png";
import lake from "@novnski/client-runtime/agent-avatars/lake.png";
import sunset from "@novnski/client-runtime/agent-avatars/sunset.png";
import {
  type agentPortraits,
  agentCountLabel,
  type agentRepliesForTurn,
} from "@novnski/client-runtime/state/thread-subagents";
import { ChevronRightIcon } from "@novnski/icons";
import { T, useMessages } from "gt-react";
import { cn } from "~/lib/utils";
import { InlineButton } from "../ui/button";
import { AgentElapsed } from "./AgentElapsed";
import { toSubagentElapsedInput } from "./threadSubagentsPanel.logic";

const portraits = [mountains, sunset, lake];

export function AgentAvatar({
  portrait,
  active,
  small = false,
}: {
  portrait: number;
  active?: boolean;
  small?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative shrink-0 rounded-full bg-background ring-2 ring-background",
        small ? "size-6" : "size-9",
      )}
    >
      <img alt="" className="size-full rounded-full" src={portraits[portrait]} />
      {active ? (
        <span className="absolute end-0 bottom-0 size-2.5 rounded-full border-2 border-background bg-info" />
      ) : null}
    </span>
  );
}

export function AgentReplies({
  replies,
  portraitFor,
  onOpen,
  onStop,
}: {
  portraitFor: ReturnType<typeof agentPortraits>;
  replies: NonNullable<ReturnType<typeof agentRepliesForTurn>>;
  onOpen: () => void;
  onStop: (() => void) | undefined;
}) {
  const m = useMessages();
  return (
    <div className="mx-auto flex w-full max-w-(--chat-content-max-width) items-center gap-2 pb-2 text-xs text-muted-foreground">
      <button
        type="button"
        data-testid="agent-replies"
        onClick={onOpen}
        className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-xl px-2 text-start hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        <span className="flex shrink-0 -space-x-1.5 pe-0.5">
          {replies.identities.map((identity) => (
            <AgentAvatar key={identity} portrait={portraitFor(identity)} small />
          ))}
        </span>
        <span className="shrink-0 text-chrome font-medium text-info-foreground">
          {agentCountLabel(replies.count, m)}
        </span>
        {replies.status ? <span className="min-w-0 truncate">· {replies.status}</span> : null}
        {replies.timing ? (
          <span className="shrink-0">
            · <AgentElapsed compact agent={toSubagentElapsedInput(replies.timing)} />
          </span>
        ) : null}
        <ChevronRightIcon aria-hidden className="size-3.5 shrink-0" />
      </button>
      {onStop ? (
        <InlineButton onClick={onStop}>
          <T>Stop</T>
        </InlineButton>
      ) : null}
    </div>
  );
}
