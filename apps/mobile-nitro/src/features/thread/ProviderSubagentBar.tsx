import type { EnvironmentId, ThreadId } from "@novnski/contracts/baseSchemas";
import { msg } from "gt-i18n";
import { type StackNavigationProp, useNavigation } from "nitro-ui-navigation";
import { Text } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { Button } from "../../ui/Button.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ProviderIcon } from "../modelPicker/ProviderIcon.tsx";
import { ReadOnlyComposerBar } from "./ReadOnlyComposerBar.tsx";

/**
 * apps/mobile's ProviderSubagentBar: stands in for the composer on provider-native subagent
 * threads, showing the model, an optional "Work" inspector sheet, and "Open parent".
 */
export function ProviderSubagentBar(props: {
  readonly provider: { readonly driver: string; readonly iconUrl?: string | undefined } | null;
  readonly modelLabel: string;
  readonly effortLabel: string | null;
  readonly onOpenParent: (() => void) | null;
  /** Set for providers whose children Acvila reads on demand instead of streaming. */
  readonly inspect: { readonly environmentId: EnvironmentId; readonly threadId: ThreadId } | null;
}) {
  const theme = useTheme();
  const m = useMessages();
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  return (
    <ReadOnlyComposerBar
      actions={
        <>
          {props.inspect ? (
            <Button
              label={m(msg({ context: "noun, opens the subagent's work log" })`Work`)}
              tone="secondary"
              compact
              onPress={() => navigation.push("NativeChildWork", props.inspect!)}
            />
          ) : null}
          {props.onOpenParent ? (
            <Button
              label={m(msg("Open parent"))}
              tone="secondary"
              compact
              onPress={props.onOpenParent}
            />
          ) : null}
        </>
      }
    >
      {props.provider ? (
        <ProviderIcon driver={props.provider.driver} iconUrl={props.provider.iconUrl} size={14} />
      ) : null}
      <Text
        fontSize={13}
        fontWeight="medium"
        color={theme.foreground}
        numberOfLines={1}
        iosRenderer="label"
        layout={{ flexShrink: 1, minWidth: 0 }}
      >
        {props.modelLabel}
      </Text>
      <Text fontSize={13} color={theme.muted} numberOfLines={1} iosRenderer="label">
        {[props.effortLabel, m(msg("Runs on its own"))].filter(Boolean).join(" · ")}
      </Text>
    </ReadOnlyComposerBar>
  );
}
