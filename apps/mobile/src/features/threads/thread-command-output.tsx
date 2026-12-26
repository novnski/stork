import { T, useGT } from "gt-react-native";
import type { EnvironmentId, ThreadId, TurnItemId } from "@novnski/contracts/baseSchemas";
import {
  TERMINAL_PALETTES,
  terminalOutputPlainText,
  terminalOutputSpans,
} from "@novnski/shared/terminalOutput";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type React from "react";
import { toolOutputPreview } from "@novnski/client-runtime/work-log/item-detail";
import { Sheet } from "../../components/ui/Sheet";
import { useMemo, useRef, useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { clamp, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { tryCopyTextWithHaptic } from "../../lib/copyTextWithHaptic";
import { useDeadlinePassed } from "../../lib/clock";
import { cn } from "../../lib/cn";
import { useServerConfigs } from "../../state/entities";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useEnvironmentQuery } from "../../state/query";

const FOLLOW_SLACK = 8;

export function WorkCopyButton({ text, command }: { text: string; command?: boolean }) {
  const gt = useGT();
  const [until, setUntil] = useState<number | null>(null);
  const expired = useDeadlinePassed(until);
  return (
    <Button
      tone="text"
      label={until !== null && !expired ? gt`Copied` : command ? gt`Copy command` : gt`Copy output`}
      onPress={async () => {
        if (await tryCopyTextWithHaptic(text)) setUntil(Date.now() + 1500);
        else Dialog.alert(gt`Could not copy`, gt`Try again.`);
      }}
    />
  );
}

export function OutputActions({
  text,
  truncated,
  children,
}: {
  text: string;
  truncated: boolean;
  children?: React.ReactNode;
}) {
  const gt = useGT();
  const [open, setOpen] = useState<boolean | null>(null);
  const insets = useSafeAreaInsets();
  return (
    <>
      <View className="min-h-11 flex-row flex-wrap items-center gap-2">
        {children}
        <WorkCopyButton text={text} />
        {truncated ? (
          <Button tone="text" label={gt`View full output`} onPress={() => setOpen(true)} />
        ) : null}
      </View>
      {open !== null ? (
        <Sheet fullHeight open={open} title={gt`Tool output`} onClose={() => setOpen(null)}>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            className="flex-1"
            contentContainerStyle={{ padding: 16 }}
          >
            <Text selectable className="font-mono text-sm text-foreground">
              {text}
            </Text>
          </ScrollView>
          <View
            className="min-h-11 flex-row items-center justify-between px-4"
            style={{ paddingBottom: Math.max(16, insets.bottom) }}
          >
            <WorkCopyButton text={text} />
            <Button tone="text" label={gt`Done`} onPress={() => setOpen(false)} />
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

export function useCommandOutputStreaming(environmentId: EnvironmentId): boolean {
  return (
    useServerConfigs().get(environmentId)?.environment.capabilities.commandOutputStreaming === true
  );
}

/** Mount only while useCommandOutputStreaming holds; unmount to stop subscriptions for collapsed rows or other threads. */
export function ThreadCommandOutput(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly itemId: TurnItemId;
  readonly resizeLabel?: string;
  readonly themeAppearance: "light" | "dark";
}) {
  const gt = useGT();
  const { data, error, refresh } = useEnvironmentQuery(
    orchestrationEnvironment.v2.commandOutput({
      environmentId: props.environmentId,
      input: { threadId: props.threadId, itemId: props.itemId },
    }),
  );
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const followRef = useRef(true);
  const text = data?.output.text ?? "";
  const settled = data && !data.running ? terminalOutputPlainText(text) : null;
  const preview = settled !== null && !props.resizeLabel ? toolOutputPreview(settled) : null;
  const visible = preview !== null && preview !== settled ? preview : text;
  const spans = useMemo(
    () => terminalOutputSpans(visible, TERMINAL_PALETTES[props.themeAppearance]),
    [visible, props.themeAppearance],
  );
  if (text.length === 0 && data?.savedOutputPath === undefined) {
    const message = error
      ? gt`Couldn't load output: ${{ error }}`
      : data === null
        ? gt`Loading output…`
        : data.running
          ? null
          : gt`No output.`;
    return message === null ? null : (
      <View>
        <Text className="pt-1.5 font-mono text-2xs leading-normal text-foreground-muted">
          {message}
        </Text>
        {error ? <Button tone="text" label={gt`Retry loading output`} onPress={refresh} /> : null}
      </View>
    );
  }
  const content = (
    <>
      {data?.output.truncated ? (
        <Text className="pb-0.5 text-3xs text-foreground-muted">
          <T>Earlier output not shown</T>
        </Text>
      ) : null}
      <Text
        selectable
        className={cn(
          "font-mono text-2xs text-foreground-muted",
          !props.resizeLabel && "leading-normal",
        )}
      >
        {spans.map((span, index) =>
          span.style === null ? (
            span.text
          ) : (
            // Spans are rebuilt from scratch on every update and never reorder.
            // oxlint-disable-next-line react/no-array-index-key
            <Text key={index} style={span.style}>
              {span.text}
            </Text>
          ),
        )}
      </Text>
    </>
  );
  const output =
    preview !== null ? (
      content
    ) : (
      <ScrollView
        ref={scrollRef}
        nestedScrollEnabled
        directionalLockEnabled
        showsVerticalScrollIndicator
        className={props.resizeLabel ? "shrink" : "max-h-60"}
        onLayout={() => {
          if (followRef.current) scrollRef.current?.scrollToEnd({ animated: false });
        }}
        contentContainerStyle={{ paddingRight: 8 }}
        scrollEventThrottle={100}
        onScroll={(event) => {
          const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
          followRef.current =
            contentSize.height - contentOffset.y - layoutMeasurement.height <= FOLLOW_SLACK;
        }}
        onContentSizeChange={() => {
          if (followRef.current) scrollRef.current?.scrollToEnd({ animated: false });
        }}
      >
        {content}
      </ScrollView>
    );
  return (
    <>
      {props.resizeLabel && (text.length > 120 || text.trimEnd().includes("\n")) ? (
        <ResizableOutput label={props.resizeLabel}>{output}</ResizableOutput>
      ) : (
        <View className="pt-1.5">{output}</View>
      )}
      {settled ? (
        <OutputActions text={settled} truncated={preview !== null && preview !== settled} />
      ) : null}
      {data?.savedOutputPath !== undefined ? (
        <CommandOutputNotice path={data.savedOutputPath} />
      ) : null}
    </>
  );
}

export function CommandOutputNotice({ path }: { path: string | null }) {
  const gt = useGT();
  const [until, setUntil] = useState<number | null>(null);
  const expired = useDeadlinePassed(until);
  return (
    <View className="flex-row flex-wrap items-center">
      <Text className="text-xs text-foreground-muted">{gt`Output truncated`}</Text>
      {path ? (
        <Button
          tone="text"
          label={until !== null && !expired ? gt`Copied` : gt`Copy log path`}
          onPress={async () => {
            if (await tryCopyTextWithHaptic(path)) setUntil(Date.now() + 1500);
            else Dialog.alert(gt`Could not copy`, gt`Try again.`);
          }}
        />
      ) : null}
    </View>
  );
}

function ResizableOutput({ label, children }: { label: string; children: React.ReactNode }) {
  const gt = useGT();
  const max = Math.max(64, Math.floor(useWindowDimensions().height * 0.5));
  const height = useSharedValue(64);
  const start = useSharedValue(0);
  const gesture = usePanGesture({
    onBegin: () => {
      start.set(Math.min(height.value, max));
    },
    onUpdate: (event) => {
      height.set(clamp(start.value + event.translationY, 32, max));
    },
  });
  const style = useAnimatedStyle(() => ({ maxHeight: Math.min(max, height.value) }));
  return (
    <View className="border-t border-border-subtle pt-1.5">
      <Animated.View className="pl-3" style={style}>
        {children}
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={[gt`Resize command output`, label].join(", ")}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => {
            const delta = event.nativeEvent.actionName === "increment" ? 32 : -32;
            height.set(clamp(Math.min(height.value, max) + delta, 32, max));
          }}
          className="-mt-8 h-14 w-24 self-center items-center justify-end pb-2"
        >
          <View className="h-1 w-9 rounded-full bg-foreground-muted/40" />
        </View>
      </GestureDetector>
    </View>
  );
}
