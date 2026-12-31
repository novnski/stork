import type {
  PendingApproval,
  PendingUserInput,
} from "@novnski/client-runtime/work-log/thread-feed";
import { textDirection } from "@novnski/shared/textDirection";
import { T, useGT, useMessages } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  FadeInDown,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  type DerivedValue,
} from "react-native-reanimated";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { resumeRequest } from "../../state/postponed-requests";
import { approvalLabel } from "./PendingApprovalCard";

/** The soft ring around the card, which draws outside its bounds. */
export const REQUEST_RING_WIDTH = 4;
const PILL_ENTERING = FadeInDown.duration(200).reduceMotion(ReduceMotion.System);
const PILL_EXITING = FadeOut.duration(120).reduceMotion(ReduceMotion.System);

/**
 * What the agent waits for, in the composer's place: the one spot the user always looks. Its
 * border is the one no other card has.
 */
export function ComposerRequest(props: {
  readonly title: ReactNode;
  readonly detail?: string | null | undefined;
  readonly position?: string | undefined;
  readonly maxHeight: DerivedValue<number>;
  readonly onLayout?: (event: LayoutChangeEvent) => void;
  readonly onLater: () => void;
  readonly dismiss?:
    | { readonly label: string; readonly disabled: boolean; readonly onDismiss: () => void }
    | undefined;
  readonly children: ReactNode;
}) {
  const { detail, dismiss, maxHeight } = props;
  const heightStyle = useAnimatedStyle(() => ({ maxHeight: maxHeight.value }));
  const direction = textDirection(detail ?? "");
  return (
    <Animated.View
      onLayout={props.onLayout}
      className="rounded-3xl border-2 border-primary bg-card-alt shadow-[0_0_0_4px] shadow-primary/20"
      style={heightStyle}
    >
      <View className="shrink gap-2.5 overflow-hidden rounded-[22px] px-3.5 pb-3.5 pt-2.5">
        <View className="min-h-9 flex-row items-center gap-2">
          <Text className="shrink-0 font-acvila-semibold text-xs">{props.title}</Text>
          <Text
            className="min-w-0 flex-1 text-xs text-foreground-muted"
            style={direction ? { writingDirection: direction } : undefined}
            numberOfLines={1}
          >
            {detail}
          </Text>
          {props.position ? (
            <Text className="text-xs tabular-nums text-foreground-muted">{props.position}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={props.onLater}
            className="min-h-9 justify-center px-1.5 active:opacity-60"
          >
            <Text className="font-acvila-semibold text-xs text-foreground-muted">
              <T context="verb, puts a question off">Later</T>
            </Text>
          </Pressable>
          {dismiss ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dismiss.label}
              accessibilityState={{ disabled: dismiss.disabled }}
              disabled={dismiss.disabled}
              hitSlop={6}
              onPress={dismiss.onDismiss}
              className={cn(
                "-mr-1 size-9 items-center justify-center rounded-full active:opacity-60",
                dismiss.disabled && "opacity-50",
              )}
            >
              <SymbolView
                name="xmark"
                size={13}
                tintColorClassName="accent-icon-muted"
                type="monochrome"
              />
            </Pressable>
          ) : null}
        </View>
        {props.children}
      </View>
    </Animated.View>
  );
}

/** The reminder that stays above the composer after "Later", until the request is answered. */
export function PostponedRequestPill(props: {
  readonly request: PendingUserInput | PendingApproval;
}) {
  const { request } = props;
  const gt = useGT();
  const m = useMessages();
  const text =
    "questions" in request ? (request.questions[0]?.question ?? "") : m(approvalLabel(request));
  return (
    <Animated.View
      className="items-center px-4 pb-2"
      entering={PILL_ENTERING}
      exiting={PILL_EXITING}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Needs your answer: ${{ question: text }}`}
        onPress={() => resumeRequest(request.requestId)}
        className="min-h-11 max-w-full flex-row items-center gap-2 rounded-full bg-primary pl-3.5 pr-4 active:opacity-80"
      >
        <SymbolView
          name="text.bubble"
          size={16}
          tintColorClassName="accent-primary-foreground"
          type="monochrome"
        />
        <Text className="shrink-0 font-acvila-semibold text-sm text-primary-foreground">
          <T>Needs your answer</T>
        </Text>
        <Text className="min-w-0 shrink text-sm text-primary-foreground/85" numberOfLines={1}>
          {text}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
