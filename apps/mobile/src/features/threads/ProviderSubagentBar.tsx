import {
  formatProviderSubagentStatus,
  type ProviderSubagentStatus,
} from "@novnski/client-runtime/state/thread-execution";
import type { EnvironmentId, ThreadId } from "@novnski/contracts/baseSchemas";
import { T, useGT, useMessages } from "gt-react-native";
import { useState } from "react";

import { AppText as Text } from "../../components/ui/AppText";
import { ProviderIcon } from "../../components/ProviderIcon";
import { Button } from "../../components/ui/Button";
import { NativeChildWorkSheet } from "./NativeChildWorkSheet";
import { ReadOnlyComposerBar } from "./ReadOnlyComposerBar";

export function ProviderSubagentBar(props: {
  readonly provider: { readonly driver: string; readonly iconUrl?: string | undefined } | null;
  readonly modelLabel: string;
  readonly effortLabel: string | null;
  readonly status: ProviderSubagentStatus | null;
  readonly onOpenParent: (() => void) | null;
  /** Set for providers whose children Acvila reads on demand instead of streaming. */
  readonly inspect: { readonly environmentId: EnvironmentId; readonly threadId: ThreadId } | null;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [inspecting, setInspecting] = useState(false);
  const { status } = props;
  const statusLabel = formatProviderSubagentStatus(
    status === null ? null : { ...status, startedAt: null },
    0,
    messages,
  );
  const modelDescription =
    props.effortLabel === null ? props.modelLabel : `${props.modelLabel}, ${props.effortLabel}`;

  return (
    <>
      <ReadOnlyComposerBar
        actions={
          <>
            {props.inspect ? (
              <Button
                size="compact"
                label={gt({ context: "noun, opens the subagent's work log" })`Work`}
                tone="secondary"
                onPress={() => setInspecting(true)}
              />
            ) : null}
            {props.onOpenParent ? (
              <Button
                size="compact"
                label={gt`Open parent`}
                tone="secondary"
                onPress={props.onOpenParent}
              />
            ) : null}
          </>
        }
      >
        {props.provider ? (
          <ProviderIcon
            iconUrl={props.provider.iconUrl}
            provider={props.provider.driver}
            size={14}
          />
        ) : null}
        <Text
          numberOfLines={1}
          accessibilityLabel={gt`${{ modelDescription }} subagent, ${{ statusLabel }}. It runs on its own and cannot take messages.`}
          className="min-w-0 shrink font-sans text-xs text-foreground-muted"
        >
          <Text className="font-acvila-medium text-xs text-foreground">{props.modelLabel}</Text>
          {props.effortLabel === null ? null : ` ${props.effortLabel}`}
          {" · "}
          <T>Runs on its own</T>
        </Text>
      </ReadOnlyComposerBar>
      {props.inspect && inspecting ? (
        <NativeChildWorkSheet {...props.inspect} onClose={() => setInspecting(false)} />
      ) : null}
    </>
  );
}
