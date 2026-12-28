import { useAtomValue } from "@effect/atom-react";
import {
  changeThreadSwipe,
  hasDefaultThreadSwipes,
  DEFAULT_THREAD_SWIPES,
  THREAD_SWIPE_ACTIONS,
} from "@novnski/client-runtime/state/thread-list";
import { msg } from "gt-i18n";
import { View } from "nitro-ui-renderer";
import { useMessages } from "../../i18n/messages.ts";
import { preferencesAtom, readPreferences, savePreferences } from "../../state/preferences.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { MenuOverlay } from "../../ui/MenuButton.tsx";
import { useTheme } from "../../ui/theme.ts";
import { SettingsPage } from "./controls.tsx";
export function ThreadRowsScreen() {
  const m = useMessages();
  const theme = useTheme();
  const preferences = useAtomValue(preferencesAtom);
  const swipes = preferences.threadSwipes;
  const swipeLabels = {
    settle: m(msg({ context: "verb, thread action" })`Settle`),
    pin: m(msg({ context: "verb, thread action" })`Pin`),
    "copy-thread": m(msg("Copy thread")),
    "mark-unread": m(msg("Mark unread")),
    snooze: m(msg({ context: "verb, thread action" })`Snooze`),
  };
  const swipeRows = [
    { slot: "full", title: m(msg("Full swipe")), choices: THREAD_SWIPE_ACTIONS },
    {
      slot: "secondary",
      title: m(msg("Second button")),
      choices: THREAD_SWIPE_ACTIONS.filter((id) => id !== swipes.full),
    },
  ] as const;
  return (
    <SettingsPage>
      <GroupedSection
        title={m(msg("Swipe actions"))}
        footer={m(msg("A full swipe runs the first button. Snooze opens a time picker."))}
      >
        {swipeRows.map(({ slot, title, choices }) => (
          <View key={slot}>
            <GroupedRow
              title={title}
              detail={swipeLabels[swipes[slot]]}
              accessory={<Icon name="chevron.up.chevron.down" size={12} color={theme.tertiary} />}
            />
            <MenuOverlay
              accessibilityTitle={`${title}, ${swipeLabels[swipes[slot]]}`}
              items={choices.map((id) => ({
                id,
                title: swipeLabels[id],
                group: slot,
                on: id === swipes[slot],
              }))}
              onSelect={(id) =>
                void savePreferences({
                  threadSwipes: changeThreadSwipe(readPreferences().threadSwipes, slot, id),
                })
              }
            />
          </View>
        ))}
        {!hasDefaultThreadSwipes(swipes) ? (
          <GroupedRow
            title={m(msg("Reset swipe actions"))}
            tint={theme.primaryText}
            onPress={() => void savePreferences({ threadSwipes: DEFAULT_THREAD_SWIPES })}
          />
        ) : null}
      </GroupedSection>
    </SettingsPage>
  );
}
