import {
  receiptFiles,
  type TurnReceipt as TurnReceiptData,
} from "@novnski/client-runtime/work-log/turn-receipt";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { part, plural, T, useGT, useMessages } from "gt-react-native";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { UndoTurnButton } from "./UndoTurnButton";

/** What a finished turn changed, attached to its last message. */
export function TurnReceipt(props: {
  readonly receipt: TurnReceiptData;
  readonly threadRef: ScopedThreadRef | null;
  readonly expanded: boolean;
  readonly minWidth: number;
  readonly onToggle: () => void;
  readonly onViewChanges: (summary: TurnReceiptData["summary"]) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { expanded } = props;
  const { durationMs, summary } = props.receipt;
  const { files, more, totals } = receiptFiles(summary);
  return (
    <View className="-mx-1 mb-1 mt-2.5 gap-2" style={{ minWidth: props.minWidth }}>
      <View className="overflow-hidden rounded-2xl bg-screen/70">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={props.onToggle}
          className="min-h-[52px] flex-row items-center gap-3 px-3.5 py-2 active:opacity-70"
        >
          <View className="min-w-0 flex-1">
            <Text className="font-acvila-medium text-sm tabular-nums">
              {gt`${plural(
                { count: totals.count },
                {
                  one: part`${{ count: totals.count }} file changed`,
                  other: part`${{ count: totals.count }} files changed`,
                },
              )}`}
            </Text>
            <Text className="text-xs tabular-nums text-foreground-muted">
              <LineCounts additions={totals.additions} deletions={totals.deletions} />
              {durationMs === null ? null : ` · ${formatDuration(durationMs, m)}`}
            </Text>
          </View>
          <SymbolView
            name={expanded ? "chevron.up" : "chevron.down"}
            size={12}
            tintColorClassName="accent-icon-muted"
            type="monochrome"
          />
        </Pressable>
        {expanded ? (
          <View className="border-t border-border-subtle px-3.5 py-1.5">
            {files.map((file) => (
              <View key={file.path} className="flex-row items-center gap-3 py-1">
                <Text className="min-w-0 flex-1 text-xs" numberOfLines={1} ellipsizeMode="head">
                  {file.path}
                </Text>
                <Text className="text-xs tabular-nums">
                  <LineCounts additions={file.additions} deletions={file.deletions} />
                </Text>
              </View>
            ))}
            {more > 0 ? (
              <Text className="py-1 text-xs text-foreground-muted">
                {gt`${plural(
                  { count: more },
                  {
                    one: part`${{ count: more }} more file`,
                    other: part`${{ count: more }} more files`,
                  },
                )}`}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Pressable
          accessibilityRole="button"
          onPress={() => props.onViewChanges(summary)}
          className="min-h-10 items-center justify-center rounded-full bg-secondary px-4 active:opacity-70 android:min-h-12"
        >
          <Text className="font-acvila-medium text-sm text-secondary-foreground">
            <T>View changes</T>
          </Text>
        </Pressable>
        {props.receipt.latest && props.threadRef ? (
          <UndoTurnButton threadRef={props.threadRef} runId={summary.runId} />
        ) : null}
      </View>
    </View>
  );
}

function LineCounts(props: { readonly additions: number; readonly deletions: number }) {
  return (
    <>
      <Text className="text-xs text-adaptive-emerald-700-300">+{props.additions}</Text>{" "}
      <Text className="text-xs text-danger-foreground">−{props.deletions}</Text>
    </>
  );
}
