import type { TelemetryTier } from "@novnski/contracts/settings";

export function getClientTelemetryTier(): TelemetryTier {
  return "off";
}

export function setClientTelemetryTier(_tier: TelemetryTier): void {}

export function setClientLabsReader(_reader: () => ReadonlyArray<string>): void {}

export function getClientLabs(): ReadonlyArray<string> {
  return [];
}
