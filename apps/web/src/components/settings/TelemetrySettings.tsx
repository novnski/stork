import { useAtomValue } from "@effect/atom-react";

import { primaryTelemetryLockAtom } from "~/lib/telemetryFleet";

/** Kept for compatibility with callers while product telemetry is removed. */
export function useTelemetryLockedOffMessage(): string | undefined {
  useAtomValue(primaryTelemetryLockAtom);
  return undefined;
}

/** Product telemetry settings are disabled and hidden. */
export function TelemetrySettings() {
  return null;
}
