import { useGT } from "gt-react-native";
import * as Dialog from "../../components/ui/Dialog";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { useAtomValue } from "@effect/atom-react";
import * as Effect from "effect/Effect";
import * as Notifications from "expo-notifications";
import { useState } from "react";
import { Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { requestAgentNotificationPermission } from "../agent-awareness/notificationPermissions";
import { makePermissionStatusAtom } from "../../lib/permissionStatusAtom";
import { SettingsRow } from "./components/SettingsRow";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsScreen } from "./components/SettingsScreen";

const notificationPermissionAtom = makePermissionStatusAtom<Notifications.PermissionStatus | null>({
  label: "mobile:notification-permission",
  initial: null,
  read: async () => (await Notifications.getPermissionsAsync()).status,
});

export function SettingsNotificationsRouteScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const permission = useAtomValue(notificationPermissionAtom);
  const [requesting, setRequesting] = useState(false);

  const onEnableNotifications = async () => {
    if (permission === Notifications.PermissionStatus.DENIED) {
      Dialog.alert(
        gt`Notifications disabled`,
        gt`Notifications were denied for this app. Open Settings to enable them.`,
        [
          { text: gt`Cancel`, style: "cancel" },
          { text: gt`Open Settings`, onPress: () => void Linking.openSettings() },
        ],
      );
      return;
    }
    setRequesting(true);
    try {
      await Effect.runPromise(requestAgentNotificationPermission).catch(() => undefined);
    } finally {
      setRequesting(false);
    }
  };

  return (
    <SettingsScreen title={gt`Notifications`}>
      <ScrollView
        alwaysBounceVertical
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="px-5 pt-4 gap-5"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 18) + 18,
        }}
      >
        <SettingsSection title={gt`Device Notifications`}>
          <SettingsRow
            icon="bell.badge"
            label={
              permission === Notifications.PermissionStatus.GRANTED
                ? gt`Notifications enabled`
                : gt`Enable notifications`
            }
            value={
              permission === null
                ? gt`Checking`
                : permission === Notifications.PermissionStatus.GRANTED
                  ? gt`On`
                  : permission === Notifications.PermissionStatus.DENIED
                    ? gt`Denied`
                    : gt`Off`
            }
            disabled={requesting || permission === Notifications.PermissionStatus.GRANTED}
            onPress={() => void onEnableNotifications()}
          />
        </SettingsSection>
      </ScrollView>
    </SettingsScreen>
  );
}
