import { useAtomValue } from "@effect/atom-react";
import type { ChatRowMark } from "@novnski/client-runtime/sidebar-status";
import { CHAT_TYPING_LABEL } from "@novnski/client-runtime/state/chat-header-status";
import { threadKey } from "@novnski/client-runtime/state/entities";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { textDirection } from "@novnski/shared/textDirection";
import * as Atom from "effect/reactivity/Atom";
import { useMessages } from "gt-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { waitingTextAtom } from "../../state/threads";
import { selectedThreadRowColors } from "./thread-list-row-appearance";
import { TypingDots } from "./TypingDots";

const NOTHING_ASKED = Atom.make<string | null>(null).pipe(
  Atom.withLabel("mobile:chat-row:nothing-asked"),
);

const AVATAR_HEIGHT = 36;
export const CHAT_ROW_PROVIDER_ICON_SIZE = 26;

const directionStyle = (text: string) => {
  const direction = textDirection(text);
  return direction ? { writingDirection: direction } : undefined;
};

/**
 * A chat in the list: who it is with, its title and time, and what was last said. The two lines
 * under the title keep their height whatever they hold, so a status that comes or goes never
 * moves the list.
 */
export function ChatRowLines(props: {
  readonly threadRef: ScopedThreadRef;
  /** The agent it is with, or the checkbox while rows are being selected. */
  readonly avatar: ReactNode;
  readonly title: string;
  readonly titleClassName: string;
  readonly timeLabel: string;
  readonly timeClassName: string;
  readonly topTrailing: ReactNode;
  readonly mark: ChatRowMark | null;
  readonly text: string | null;
  readonly textClassName: string;
  /** For what waits on the user. */
  readonly strongTextClassName: string;
  /** Shown for a status the user styled, or one without a mark of its own. */
  readonly badge: ReactNode;
  readonly selected: boolean;
  readonly titleLineHeight: number;
  readonly previewLineHeight: number;
  /** What a search found, in place of the preview. */
  readonly searchExcerpt: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View
        className="items-center justify-center"
        style={{ width: CHAT_ROW_PROVIDER_ICON_SIZE, height: AVATAR_HEIGHT }}
      >
        {props.avatar}
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2" style={{ height: props.titleLineHeight }}>
          <Text className={cn("min-w-0 flex-1", props.titleClassName)} numberOfLines={1}>
            {props.title}
          </Text>
          {props.topTrailing}
          <Text className={cn("text-xs tabular-nums", props.timeClassName)}>{props.timeLabel}</Text>
        </View>
        {props.searchExcerpt ?? <ChatRowPreview {...props} />}
      </View>
    </View>
  );
}

function ChatRowPreview(props: Omit<Parameters<typeof ChatRowLines>[0], "searchExcerpt">) {
  const m = useMessages();
  const { mark, previewLineHeight, selected } = props;
  const asked = useAtomValue(
    mark === "question" ? waitingTextAtom(threadKey(props.threadRef)) : NOTHING_ASKED,
  );
  const text = asked ?? props.text ?? "";
  const typing = mark === "typing";
  return (
    <View
      className="mt-0.5 flex-row items-end gap-2 overflow-hidden"
      style={{ height: previewLineHeight * 2 }}
    >
      <View className="h-full min-w-0 flex-1">
        {typing ? (
          <View className="flex-row items-center gap-1.5" style={{ height: previewLineHeight }}>
            <TypingDots
              small
              className={selected ? "bg-thread-selected-foreground" : "bg-primary-text"}
            />
            <Text
              className={cn(
                "shrink text-sm",
                selected ? selectedThreadRowColors.foregroundClassName : "text-primary-text",
              )}
              numberOfLines={1}
            >
              {m(CHAT_TYPING_LABEL)}
            </Text>
          </View>
        ) : null}
        <Text
          className={cn(
            "text-sm",
            mark === "question" ? props.strongTextClassName : props.textClassName,
          )}
          style={directionStyle(text)}
          numberOfLines={typing ? 1 : 2}
        >
          {text}
        </Text>
      </View>
      {mark === "question" ? (
        <View className="size-5 items-center justify-center rounded-full bg-primary">
          <Text
            className="font-acvila-semibold text-xs text-primary-foreground"
            allowFontScaling={false}
          >
            ?
          </Text>
        </View>
      ) : mark === "unread" ? (
        <View className="mb-1 size-2.5 rounded-full bg-primary" />
      ) : mark === "badge" ? (
        <View className="justify-center" style={{ height: previewLineHeight }}>
          {props.badge}
        </View>
      ) : null}
    </View>
  );
}
