import { Text, View } from "nitro-ui-renderer";

import { Icon } from "./Icon.tsx";
import { useTheme } from "./theme.ts";

/** What a section of a sheet says before it has anything to show. */
export function EmptySection(props: {
  readonly icon: string;
  readonly title: string;
  readonly detail: string;
}) {
  const theme = useTheme();
  return (
    <View layout={{ alignItems: "center", gap: 6, paddingHorizontal: 32, paddingVertical: 32 }}>
      <View
        layout={{
          width: 56,
          height: 56,
          marginBottom: 6,
          alignItems: "center",
          justifyContent: "center",
        }}
        style={{ background: theme.subtle, cornerRadius: 28 }}
      >
        <Icon name={props.icon} size={24} color={theme.iconMuted} />
      </View>
      <Text fontSize={17} fontWeight="semibold" color={theme.foreground} textAlign="center">
        {props.title}
      </Text>
      <Text fontSize={14} color={theme.muted} textAlign="center" numberOfLines={0}>
        {props.detail}
      </Text>
    </View>
  );
}
