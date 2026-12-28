import { msg, useGT, useMessages, type Msg } from "gt-react-native";
import { Pressable, View } from "react-native";
import { AppText as Text } from "../../../../components/ui/AppText";
import type { MobileThemeMode } from "../../../../lib/mobileTheme";
import { cn } from "../../../../lib/cn";
import { useAppearancePreferences } from "../AppearancePreferencesProvider";
const APPEARANCE_MODES: ReadonlyArray<{
  readonly id: MobileThemeMode;
  readonly label: string | Msg;
}> = [
  { id: "system", label: msg({ context: "appearance follows the system" })`System` },
  { id: "light", label: msg({ context: "light appearance" })`Light` },
  { id: "dark", label: msg({ context: "dark appearance" })`Dark` },
];

export function ThemeAppearanceSection() {
  const gt = useGT();
  const m = useMessages();
  const { isReady, setThemeMode, themeMode } = useAppearancePreferences();
  return (
    <View className="gap-2">
      <Text className="px-2 text-sm text-foreground-muted">{gt`Color scheme`}</Text>
      <View accessibilityRole="radiogroup" className="flex-row rounded-2xl bg-grouped-card p-1">
        {APPEARANCE_MODES.map(({ id, label }) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: themeMode === id, disabled: !isReady }}
            disabled={!isReady}
            onPress={() => setThemeMode(id)}
            className={cn("min-w-0 flex-1 rounded-xl px-2 py-3", themeMode === id && "bg-subtle")}
          >
            <Text
              className={cn(
                "text-center text-base",
                themeMode === id ? "font-acvila-medium text-foreground" : "text-foreground-muted",
              )}
            >
              {m(label)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
