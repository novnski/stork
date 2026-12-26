import { settlePromise } from "@novnski/client-runtime/state/runtime";
import { useGT, useMessages } from "gt-react";
import { useState, useSyncExternalStore } from "react";

import {
  hasDesktopNotifications,
  hasNotificationSound,
  NOTIFICATION_MODE_LABELS,
  unlockNotificationAudio,
} from "../../threadNotifications";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { InlineButton } from "../ui/button";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

function readPermission() {
  return typeof Notification !== "undefined" && window.isSecureContext
    ? Notification.permission
    : "unavailable";
}

function watchPermission(refresh: () => void) {
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

export function NotificationSettings() {
  const searchableSetting = useSearchableSetting();
  const gt = useGT();
  const m = useMessages();
  const mode = useScopedSettings((settings) => settings.notificationMode);
  const updateSettings = useUpdateScopedSettings();
  const [permissionMessage, setPermissionMessage] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const permission = useSyncExternalStore(watchPermission, readPermission);
  const blocked = hasDesktopNotifications(mode) && permission !== "granted";
  const guidance = permission === "granted" ? null : permissionMessage;

  return (
    <SettingsRow
      {...searchableSetting("thread-notifications")}
      description={
        guidance ??
        gt`Show system alerts or play a sound when a thread finishes, fails, or needs input while Acvila is open.`
      }
      status={
        hasDesktopNotifications(mode) || guidance ? (
          <div className="flex flex-wrap items-center gap-1.5" role="status">
            {blocked
              ? permission === "unavailable"
                ? gt`System notifications are unavailable.`
                : permission === "denied"
                  ? gt`System notifications are blocked.`
                  : gt`System notifications need permission.`
              : hasDesktopNotifications(mode)
                ? gt`Notification permission granted`
                : null}
            {(blocked || guidance) && mode !== "sound" ? (
              <InlineButton
                disabled={requesting}
                onClick={() => {
                  unlockNotificationAudio();
                  updateSettings({ notificationMode: "sound" });
                  setPermissionMessage(null);
                }}
              >{gt`Use sound only`}</InlineButton>
            ) : null}
          </div>
        ) : null
      }
      control={
        <Select
          value={mode}
          disabled={requesting}
          onValueChange={async (value) => {
            if (
              value !== "off" &&
              value !== "notifications" &&
              value !== "sound" &&
              value !== "notifications-and-sound"
            )
              return;
            setPermissionMessage(null);
            if (hasNotificationSound(value)) unlockNotificationAudio();
            if (hasDesktopNotifications(value)) {
              if (typeof Notification === "undefined" || !window.isSecureContext) {
                setPermissionMessage(
                  gt`Notifications need a supported browser over HTTPS, or the desktop app. Sound only is still available.`,
                );
                return;
              }
              setRequesting(true);
              const permission = await settlePromise(() => Notification.requestPermission());
              setRequesting(false);
              if (permission._tag === "Failure") {
                setPermissionMessage(
                  gt`Notifications are unavailable in this browser. Sound only is still available.`,
                );
                return;
              }
              if (permission.value !== "granted") {
                setPermissionMessage(
                  gt`Allow notifications in your browser or system settings, then choose this option again. Sound only is still available.`,
                );
                return;
              }
            }
            updateSettings({ notificationMode: value });
          }}
        >
          <SelectTrigger size="sm" className="w-full sm:w-56" aria-label={gt`Thread notifications`}>
            <SelectValue>{m(NOTIFICATION_MODE_LABELS[mode])}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {Object.entries(NOTIFICATION_MODE_LABELS).map(([value, label]) => (
              <SelectItem key={value} hideIndicator value={value}>
                {m(label)}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
