import type { ScopedThreadRef } from "@novnski/contracts/environment";
import * as Notifications from "expo-notifications";

import { whenRootNavigationReady } from "../../lib/rootNavigation";
import { consumeAndroidLaunchIntent } from "../../native/androidLaunchIntent";
import { setAndroidThreadOnScreen } from "./androidNotifications";
import { foregroundNotificationBehavior } from "./foregroundNotificationBehavior";
import {
  encodeThreadDeepLink,
  routeAgentNotificationResponseOnce,
  threadDeepLinkOnScreen,
} from "./notificationPayload";
import { consumeLastAgentNotificationResponse } from "./notificationResponseConsumer";

let deepLinkOnScreen: string | null = null;
let deepLinksAsked: ReadonlyArray<string | null> = [];

/** The threads whose question a card in the app already asks, so no banner repeats it. */
export function setAgentNotificationThreadsAsked(threads: ReadonlyArray<ScopedThreadRef>): void {
  deepLinksAsked = threads.map(encodeThreadDeepLink);
}

/** Called with the workspace pathname on every root navigation state change. */
export function setAgentNotificationPathname(pathname: string): void {
  deepLinkOnScreen = threadDeepLinkOnScreen(pathname);
  setAndroidThreadOnScreen(deepLinkOnScreen);
}

/**
 * App-lifetime notification routing: foreground presentation suppresses the
 * thread already on screen, and taps (including the cold-start tap) open the
 * notification's deep link through `navigate`.
 */
export function installAgentNotificationNavigation(navigate: (href: string) => void): () => void {
  let disposed = false;
  const handledResponseIds = new Set<string>();
  Notifications.setNotificationHandler({
    handleNotification: (notification) =>
      Promise.resolve(
        foregroundNotificationBehavior(notification, [deepLinkOnScreen, ...deepLinksAsked]),
      ),
  });

  const handleResponse = (response: Notifications.NotificationResponse): void => {
    routeAgentNotificationResponseOnce({ handledResponseIds, response, navigate });
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
  void consumeLastAgentNotificationResponse({
    getLastResponse: () => Notifications.getLastNotificationResponseAsync(),
    clearLastResponse: async () => {
      await Notifications.clearLastNotificationResponseAsync();
      if (disposed) return;
      // Wait for root navigation readiness so Android's ReactContext has an attached currentActivity.
      whenRootNavigationReady(() => {
        if (disposed) return;
        void consumeAndroidLaunchIntent("notification").catch((error: unknown) => {
          console.warn("[notifications] failed to consume launch notification intent", error);
        });
      });
    },
    handleResponse,
  });

  return () => {
    disposed = true;
    subscription.remove();
    Notifications.setNotificationHandler(null);
  };
}
