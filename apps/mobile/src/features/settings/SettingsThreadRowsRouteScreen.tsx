import {
  changeThreadSwipe,
  hasDefaultThreadSwipes,
  DEFAULT_THREAD_SWIPES,
  THREAD_SWIPE_ACTIONS,
} from "@novnski/client-runtime/state/thread-list";
import { Menu } from "../../components/ui/Menu";
import { SettingsRow } from "./components/SettingsRow";
import { useAtomValue } from "@effect/atom-react";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useGT } from "gt-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsScreen } from "./components/SettingsScreen";
import { SettingsSection } from "./components/SettingsSection";
export function SettingsThreadRowsRouteScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const ready = AsyncResult.isSuccess(preferences) && !preferences.waiting;
  const save = useAtomCommand(saveMobilePreferences);
  const swipes = (ready ? preferences.value.threadSwipes : undefined) ?? DEFAULT_THREAD_SWIPES;
  const swipeLabels = {
    settle: gt({ context: "verb, thread action" })`Settle`,
    pin: gt({ context: "verb, thread action" })`Pin`,
    "copy-thread": gt`Copy thread`,
    "mark-unread": gt`Mark unread`,
    snooze: gt({ context: "verb, thread action" })`Snooze`,
  };
  const swipeRows = [
    { slot: "full", title: gt`Full swipe`, choices: THREAD_SWIPE_ACTIONS },
    {
      slot: "secondary",
      title: gt`Second button`,
      choices: THREAD_SWIPE_ACTIONS.filter((id) => id !== swipes.full),
    },
  ] as const;
  return (
    <SettingsScreen title={gt`Swipe actions`}>
      <ScreenScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <SettingsSection
          footer={gt`A full swipe runs the first button. Snooze opens a time picker.`}
        >
          {swipeRows.map(({ slot, title, choices }) => (
            <Menu
              key={slot}
              title={title}
              actions={choices.map((id) => ({
                id,
                title: swipeLabels[id],
                state: id === swipes[slot] ? ("on" as const) : ("off" as const),
              }))}
              onPressAction={({ nativeEvent }) => {
                const id = nativeEvent.event;
                void save({
                  transform: (current) => ({
                    threadSwipes: changeThreadSwipe(
                      current.threadSwipes ?? DEFAULT_THREAD_SWIPES,
                      slot,
                      id,
                    ),
                  }),
                });
              }}
            >
              <SettingsRow
                disabled={!ready}
                icon={slot === "full" ? "arrow.left" : "ellipsis"}
                label={title}
                valuePosition="trailing"
                value={swipeLabels[swipes[slot]]}
              />
            </Menu>
          ))}
          {!hasDefaultThreadSwipes(swipes) ? (
            <Button
              label={gt`Reset swipe actions`}
              tone="text"
              fullWidth
              onPress={() => void save({ threadSwipes: DEFAULT_THREAD_SWIPES })}
            />
          ) : null}
        </SettingsSection>
      </ScreenScrollView>
    </SettingsScreen>
  );
}
