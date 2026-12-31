import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";

import { useTheme } from "../../ui/theme.ts";

/**
 * apps/mobile's ReadOnlyComposerBar: stands where the composer would for a thread that takes no
 * messages, as a small note so it is not mistaken for a field to type in.
 */
export function ReadOnlyComposerBar(props: {
  readonly children: ReactNode;
  readonly actions?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      layout={{
        alignSelf: "center",
        maxWidth: "100%",
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 4,
        paddingLeft: 16,
        paddingRight: 4,
        borderWidth: 1,
      }}
      style={{
        background: theme.cardAlt,
        borderColor: theme.borderSubtle,
        cornerRadius: 24,
      }}
    >
      <View
        layout={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          flexShrink: 1,
          minWidth: 0,
          paddingVertical: 4,
          paddingRight: 12,
        }}
      >
        {props.children}
      </View>
      {props.actions}
    </View>
  );
}
