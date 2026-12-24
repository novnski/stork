import type { ServerTelemetryStatus } from "@novnski/contracts/server";
import * as Atom from "effect/reactivity/Atom";

import { appAtomRegistry } from "~/rpc/atomRegistry";
import { environmentPresentations } from "~/state/presentation";
import { environmentSession } from "~/state/session";

import {
  createTelemetryFleet,
  type TelemetryHost,
  telemetryHostsAtom,
} from "./telemetryFleet.logic";

type PrimaryTelemetryLock = TelemetryHost & { readonly status: ServerTelemetryStatus };

const hostsAtom = telemetryHostsAtom({
  presentationsAtom: environmentPresentations.presentationsAtom,
  sessionStateAtom: environmentSession.sessionStateAtom,
});

export const primaryTelemetryLockAtom = Atom.make((): PrimaryTelemetryLock | null => null).pipe(
  Atom.withLabel("web-primary-telemetry-lock"),
);

export const telemetryFleet = createTelemetryFleet({
  registry: appAtomRegistry,
  hostsAtom,
  writeHost: async () => undefined,
  readLocal: () => ({ tier: "off" }),
  subscribeLocal: () => () => {},
  saveLocal: async () => true,
  applyLocalEffects: () => {},
});

/** Outbound telemetry and tier syncing are disabled. */
export function startTelemetry(): () => void {
  return () => {};
}
