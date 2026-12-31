import {
  receiptFiles,
  type TurnReceipt as TurnReceiptData,
} from "@novnski/client-runtime/work-log/turn-receipt";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg, part, plural } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { colorWithAlpha, useTheme } from "../../ui/theme.ts";
import { UndoTurnButton } from "./UndoTurnButton.tsx";

const HEADER = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingHorizontal: 12,
  paddingVertical: 9,
} as const;
const COUNTS = { flexDirection: "row", alignItems: "center", gap: 5 } as const;
const FILES = { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 } as const;
const FILE = { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 26 } as const;
const VIEW_CHANGES = {
  minHeight: 34,
  justifyContent: "center",
  paddingHorizontal: 14,
} as const;
const GROW = { flex: 1, minWidth: 0 } as const;
const MAX_PATH_LENGTH = 32;

// The file name is at the end, and the native label can only cut there.
const shortPath = (path: string) =>
  path.length > MAX_PATH_LENGTH ? `…${path.slice(1 - MAX_PATH_LENGTH)}` : path;

function LineCounts(props: { readonly additions: number; readonly deletions: number }) {
  const theme = useTheme();
  return (
    <View layout={COUNTS}>
      <Text fontSize={13} color={theme.online}>{`+${props.additions}`}</Text>
      <Text fontSize={13} color={theme.danger}>{`−${props.deletions}`}</Text>
    </View>
  );
}

/** What a finished turn changed, attached to its last message. */
export function TurnReceipt(props: {
  readonly receipt: TurnReceiptData;
  readonly threadRef: ScopedThreadRef;
  readonly open: boolean;
  readonly width: number;
  readonly onToggle: () => void;
  readonly onViewChanges: () => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { summary, durationMs } = props.receipt;
  const { files, more, totals } = receiptFiles(summary);
  return (
    <View layout={{ width: props.width, gap: 8, marginTop: 10, marginBottom: 4 }}>
      <View
        layout={{ overflow: "hidden" }}
        style={{ background: colorWithAlpha(theme.screen, 0.7), cornerRadius: 14 }}
      >
        <Pressable onPress={props.onToggle} layout={HEADER}>
          <View layout={{ ...GROW, gap: 2 }}>
            <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
              {m(
                msg`${plural({ count: totals.count }, { one: part`${{ count: totals.count }} file changed`, other: part`${{ count: totals.count }} files changed` })}`,
              )}
            </Text>
            <View layout={COUNTS}>
              <LineCounts additions={totals.additions} deletions={totals.deletions} />
              {durationMs === null ? null : (
                <Text fontSize={13} color={theme.muted}>
                  {`· ${formatDuration(durationMs, m)}`}
                </Text>
              )}
            </View>
          </View>
          <Icon
            name={props.open ? "chevron.up" : "chevron.down"}
            size={12}
            color={theme.iconSubtle}
          />
        </Pressable>
        {props.open ? (
          <>
            <View layout={{ height: 1 }} style={{ background: theme.borderSubtle }} />
            <View layout={FILES}>
              {files.map((file) => (
                <View key={file.path} layout={FILE}>
                  <Text
                    fontSize={13}
                    color={theme.foreground}
                    numberOfLines={1}
                    iosRenderer="core-text"
                    layout={GROW}
                  >
                    {shortPath(file.path)}
                  </Text>
                  <LineCounts additions={file.additions} deletions={file.deletions} />
                </View>
              ))}
              {more > 0 ? (
                <Text fontSize={13} color={theme.muted} layout={{ paddingVertical: 5 }}>
                  {m(
                    msg`${plural({ count: more }, { one: part`${{ count: more }} more file`, other: part`${{ count: more }} more files` })}`,
                  )}
                </Text>
              ) : null}
            </View>
          </>
        ) : null}
      </View>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Pressable
          onPress={props.onViewChanges}
          layout={VIEW_CHANGES}
          style={{ background: theme.secondaryButton, cornerRadius: 17 }}
        >
          <Text fontSize={14} fontWeight="medium" color={theme.secondaryButtonForeground}>
            {m(msg("View changes"))}
          </Text>
        </Pressable>
        {props.receipt.latest ? (
          <UndoTurnButton threadRef={props.threadRef} runId={summary.runId} />
        ) : null}
      </View>
    </View>
  );
}
