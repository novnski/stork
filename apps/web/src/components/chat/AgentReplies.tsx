import { type agentRepliesForTurn } from "@novnski/client-runtime/state/thread-subagents";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import { ChevronRightIcon } from "@novnski/icons";
import { T } from "gt-react";
import { InlineButton } from "../ui/button";
import { AgentElapsed } from "./AgentElapsed";
import { toSubagentElapsedInput } from "./threadSubagentsPanel.logic";
import { EnvironmentSubagentAvatar } from "./V2LifecycleRow";

export function AgentReplies({
  environmentId,
  replies,
  onOpen,
  onStop,
}: {
  environmentId: EnvironmentId;
  replies: NonNullable<ReturnType<typeof agentRepliesForTurn>>;
  onOpen: () => void;
  onStop: (() => void) | undefined;
}) {
  return (
    <div className="mx-auto flex w-full max-w-(--chat-content-max-width) items-center gap-2 pb-2 text-xs text-muted-foreground">
      <button
        type="button"
        data-testid="agent-replies"
        onClick={onOpen}
        className="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded-xl px-2 text-start hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        <span className="flex shrink-0 items-center pe-0.5">
          {replies.agents.map((agent, index) => (
            <EnvironmentSubagentAvatar
              key={agent.identity}
              environmentId={environmentId}
              providerInstanceId={agent.providerInstanceId}
              driver={agent.driver}
              remote={agent.remoteChild}
              className={index > 0 ? "-ml-1.5" : undefined}
            />
          ))}
        </span>
        <span className="shrink-0 text-chrome font-medium text-info-foreground">
          {replies.label}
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
