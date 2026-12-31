import type { ReactNode } from "react";
import { View } from "react-native";

/**
 * What stands where the composer would for a thread that takes no messages: a small note, so it
 * is not mistaken for a field to type in. `actions` sit at its trailing edge.
 */
export function ReadOnlyComposerBar(props: {
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}) {
  return (
    <View className="min-h-11 max-w-full flex-row items-center gap-2 self-center rounded-full border border-border-subtle bg-card-alt py-1 pe-1 ps-4">
      <View className="min-w-0 shrink flex-row items-center gap-1.5 py-1 pe-3">
        {props.children}
      </View>
      {props.actions}
    </View>
  );
}
