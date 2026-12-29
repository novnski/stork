import {
  CHAT_HEADINGS,
  CHAT_VIEWS,
  PRIORITY_CHOICES,
  togglePriority,
  type ChatHeading,
} from "@novnski/client-runtime/sidebar-chats";
import type { SidebarChatFilters } from "@novnski/contracts/settings";
import { useGT, useMessages } from "gt-react-native";
import { ScrollView, Text, View } from "react-native";
import { Chip } from "../../components/ui/Chip";
import { Menu } from "../../components/ui/Menu";
import { saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";

export function ChatFilters({
  filters,
  count,
  onSwitch,
}: {
  filters: SidebarChatFilters;
  count: number;
  onSwitch: () => void;
}) {
  const m = useMessages();
  const gt = useGT();
  const save = useAtomCommand(saveMobilePreferences);
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 6 }}
      >
        {CHAT_VIEWS.map(({ id, label }) => (
          <Chip
            key={id}
            selected={filters.view === id}
            label={id === "needs" && count > 0 ? `${m(label)}  ${count}` : m(label)}
            onPress={() => {
              onSwitch();
              void save({ sidebarChatFilters: { ...filters, view: id } });
            }}
          />
        ))}
        {filters.view === "all" ? (
          <Menu
            title={gt`Show in Priority`}
            actions={PRIORITY_CHOICES.map(({ id, label }) => ({
              id,
              title: m(label),
              state: filters.priority.includes(id) ? ("on" as const) : ("off" as const),
            }))}
            onPressAction={({ nativeEvent }) => {
              const choice = PRIORITY_CHOICES.find((choice) => choice.id === nativeEvent.event);
              if (choice) void save({ sidebarChatFilters: togglePriority(filters, choice.id) });
            }}
          >
            <Chip label={m(CHAT_HEADINGS.priority)} trailingIcon="chevron.down" />
          </Menu>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function ChatSection({ heading }: { heading: ChatHeading }) {
  const m = useMessages();
  return (
    <Text
      accessibilityRole="header"
      className="px-4 pt-3 pb-1 text-sm font-acvila-medium text-foreground-muted"
    >
      {m(CHAT_HEADINGS[heading])}
    </Text>
  );
}
