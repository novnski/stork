import { t3Platform } from "../../platform/native.ts";

export type NotificationPermission = "granted" | "denied" | "undetermined";

function toPermission(value: string): NotificationPermission {
  return value === "granted" || value === "denied" ? value : "undetermined";
}

export async function readNotificationPermission(): Promise<NotificationPermission> {
  return toPermission(await t3Platform().getNotificationPermission());
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  return toPermission(await t3Platform().requestNotificationPermission());
}

export function armLiveActivityForLocalWork(_input?: unknown): void {}
