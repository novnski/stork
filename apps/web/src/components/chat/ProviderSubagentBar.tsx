import {
  formatProviderSubagentStatus,
  type ProviderSubagentStatus,
} from "@novnski/client-runtime/state/thread-execution";
import { T, useGT, useMessages } from "gt-react";
import { ArrowUpLeftIcon } from "@novnski/icons";
import type { ReactNode } from "react";

import type { ProviderInstanceEntry } from "../../providerInstances";
import { Button } from "../ui/button";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { ReadOnlyComposerBar } from "./ReadOnlyComposerBar";

export function ProviderSubagentBar(props: {
  readonly provider: ProviderInstanceEntry | null;
  readonly showInstanceBadge: boolean;
  readonly modelLabel: string;
  readonly effortLabel: string | null;
  readonly status: ProviderSubagentStatus | null;
  readonly onOpenParent: (() => void) | null;
  readonly actions?: ReactNode;
}) {
  const { status } = props;
  const gt = useGT();
  const messages = useMessages();
  const modelDescription =
    props.effortLabel === null ? props.modelLabel : `${props.modelLabel}, ${props.effortLabel}`;
  const announcement = formatProviderSubagentStatus(
    status === null ? null : { ...status, startedAt: null },
    0,
    messages,
  );

  return (
    <ReadOnlyComposerBar
      actions={
        <>
          {props.actions}
          {props.onOpenParent ? (
            <Button size="xs-pill" variant="ghost" onClick={props.onOpenParent}>
              <ArrowUpLeftIcon />
              <T>Open parent</T>
            </Button>
          ) : null}
        </>
      }
    >
      <span role="status" className="sr-only">
        {gt`${{ model: modelDescription }} subagent: ${{ status: announcement }}`}
      </span>
      {props.provider ? (
        <ProviderInstanceIcon
          driverKind={props.provider.driverKind}
          displayName={props.provider.displayName}
          accentColor={props.provider.accentColor}
          acpRegistryAgentId={props.provider.acpRegistryAgentId}
          acpRegistryIconUrl={props.provider.acpRegistryIconUrl}
          showBadge={props.showInstanceBadge}
          className="h-3.5 shrink-0"
          size="compact"
          iconClassName="size-3.5"
        />
      ) : null}
      <span className="min-w-0 truncate">
        <span className="font-medium text-foreground">{props.modelLabel}</span>
        {props.effortLabel === null ? null : ` ${props.effortLabel}`}
        {" · "}
        <T>Runs on its own</T>
      </span>
    </ReadOnlyComposerBar>
  );
}
