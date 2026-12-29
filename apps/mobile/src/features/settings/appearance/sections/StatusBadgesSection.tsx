import { useAtomValue } from "@effect/atom-react";
import { View } from "react-native";
import { ThreadStatusBadge } from "../../../threads/ThreadStatusBadge";
import {
  sidebarStatusStyle,
  sidebarStatusControls,
  type SidebarStatus,
} from "@novnski/client-runtime/sidebar-status";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Button } from "../../../../components/ui/Button";
import { Menu } from "../../../../components/ui/Menu";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
import { SettingsRow } from "../../components/SettingsRow";
import { SettingsSection } from "../../components/SettingsSection";

export function StatusBadgesSection() {
  const gt = useGT();
  const m = useMessages();
  const save = useAtomCommand(saveMobilePreferences);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const [status, setStatus] = useState<SidebarStatus>("working");
  if (!AsyncResult.isSuccess(preferences)) return null;
  const appearance = sidebarStatusStyle(status, preferences.value);
  const controls = sidebarStatusControls(
    status,
    preferences.value,
    setStatus,
    (sidebarStatusStyles) => void save({ sidebarStatusStyles }),
    (sidebarStatusPlacement) => void save({ sidebarStatusPlacement }),
  );
  return (
    <SettingsSection
      title={gt`Status badges`}
      footer={gt`Choose a status to customize. Select Icon only to show an animation without text.`}
    >
      {controls.map((control, index) => (
        <Menu
          key={m(control.title)}
          title={m(control.title)}
          actions={control.choices.map(({ id, label }) => ({
            id,
            title: m(label),
            state: id === control.value ? ("on" as const) : ("off" as const),
          }))}
          onPressAction={({ nativeEvent }) => control.select(nativeEvent.event)}
        >
          <SettingsRow
            icon={
              index === 0 ? "circle.dashed" : index === 1 ? "checkmark.circle.fill" : "waveform"
            }
            label={m(control.title)}
            valuePosition="trailing"
            value={m(control.label)}
          />
        </Menu>
      ))}
      {appearance.display !== "hidden" ? (
        <View className="items-end px-5 py-3">
          <ThreadStatusBadge status={status} appearance={appearance} />
        </View>
      ) : null}
      {preferences.value.sidebarStatusPlacement === "icon" ||
      Object.keys(preferences.value.sidebarStatusStyles ?? {}).length > 0 ? (
        <Button
          label={gt`Reset status badges`}
          tone="text"
          fullWidth
          onPress={() => void save({ sidebarStatusStyles: {}, sidebarStatusPlacement: "right" })}
        />
      ) : null}
    </SettingsSection>
  );
}
