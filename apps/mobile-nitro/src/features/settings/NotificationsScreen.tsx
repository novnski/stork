import { msg } from "gt-i18n";
import { useEffect, useState } from "react";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import { onAppStateChange } from "../../platform/deviceSignals.ts";
import { acvilaPlatform } from "../../platform/native.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { showAlert } from "../../ui/uikit.ts";
import {
  type NotificationPermission,
  readNotificationPermission,
  requestNotificationPermission,
} from "../notifications/pushRegistration.ts";
import { ActionRow, SettingsPage } from "./controls.tsx";

async function alertOpenSettings(title: string, message: string): Promise<void> {
  const buttons = [
    { title: mNow(msg("Cancel")), style: "cancel" as const },
    { title: mNow(msg("Open Settings")) },
  ];
  if ((await showAlert(title, message, buttons)) === 1) acvilaPlatform().openAppSettings();
}

/** Settings -> Notifications: Device notification permissions. */
export function NotificationsScreen() {
  const m = useMessages();
  const [permission, setPermission] = useState<NotificationPermission | "checking">("checking");
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    let current = true;
    const read = () =>
      void readNotificationPermission().then((next) => {
        if (current) setPermission(next);
      });
    read();
    const stop = onAppStateChange((state) => {
      if (state === "active") read();
    });
    return () => {
      current = false;
      stop();
    };
  }, []);

  const enableNotifications = async () => {
    if (permission === "denied") {
      await alertOpenSettings(
        mNow(msg("Notifications disabled")),
        mNow(msg("Notifications were denied for this app. Open Settings to enable them.")),
      );
      return;
    }
    setRequesting(true);
    const next = await requestNotificationPermission().catch(() => null);
    setRequesting(false);
    if (next === null) {
      void showAlert(
        mNow(msg("Notifications unavailable")),
        mNow(msg("Could not request notification permission.")),
      );
      return;
    }
    setPermission(next);
    if (next === "denied") {
      void showAlert(
        mNow(msg("Notifications disabled")),
        mNow(msg("Notifications were not enabled.")),
      );
    }
  };

  return (
    <SettingsPage>
      <GroupedSection title={m(msg("Device Notifications"))}>
        <ActionRow
          icon="bell"
          title={
            permission === "granted"
              ? m(msg("Notifications enabled"))
              : m(msg("Enable notifications"))
          }
          busy={requesting || permission === "checking"}
          disabled={requesting || permission === "checking" || permission === "granted"}
          onPress={() => void enableNotifications()}
        />
      </GroupedSection>
    </SettingsPage>
  );
}
