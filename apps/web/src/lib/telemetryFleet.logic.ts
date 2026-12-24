// Telemetry tier syncing and outbound telemetry are disabled in this client.
// Pure types and exports remain for compatibility with callers.

import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type {
  ServerConfig,
  ServerSetTelemetryTierInput,
  ServerTelemetryStatus,
} from "@novnski/contracts/server";
import type { TelemetryTier } from "@novnski/contracts/settings";
import { msg } from "gt-react";
import type * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";

import type { EnvironmentPresentation } from "@novnski/client-runtime/connection";
import type { AtomCommand } from "@novnski/client-runtime/state/runtime";

export const TIERS = ["off", "minimal", "full"] as const satisfies ReadonlyArray<TelemetryTier>;

export const TIER_LABELS = {
  off: msg({ context: "telemetry level" })`Off`,
  minimal: msg({ context: "telemetry level" })`Minimal`,
  full: msg({ context: "telemetry level" })`Full`,
};

export const TIER_DESCRIPTIONS = {
  off: msg("Sends no usage data, error reports or diagnostics."),
  minimal: msg("Sends no usage data, error reports or diagnostics."),
  full: msg("Sends no usage data, error reports or diagnostics."),
} satisfies Record<TelemetryTier, string>;

export const OFF_CONFIRMATION = msg("Telemetry is disabled.");

export interface TelemetryChoice {
  readonly tier: TelemetryTier;
  readonly updatedAt?: string | undefined;
}

export type LocalTelemetryChoice = TelemetryChoice | null;

export type TelemetryHostState = "editable" | "locked" | "read_only" | "offline" | "unsupported";

export interface TelemetryHost {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly state: TelemetryHostState;
  readonly choice?: TelemetryChoice | undefined;
  readonly status?: ServerTelemetryStatus | undefined;
}

export const telemetryHostsAtom = (_input: {
  readonly presentationsAtom: Atom.Atom<ReadonlyMap<EnvironmentId, EnvironmentPresentation>>;
  readonly sessionStateAtom: (
    environmentId: EnvironmentId,
  ) => Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>;
}) => Atom.make((): ReadonlyArray<TelemetryHost> => []);

export const telemetryHostWriter =
  (
    _registry: AtomRegistry.AtomRegistry,
    _command: AtomCommand<
      { readonly environmentId: EnvironmentId; readonly input: ServerSetTelemetryTierInput },
      ServerTelemetryStatus,
      unknown
    >,
  ) =>
  async (
    _environmentId: EnvironmentId,
    _input: ServerSetTelemetryTierInput,
  ): Promise<TelemetryTier | undefined> =>
    undefined;

export const fullTelemetryTargets = (
  _hosts: ReadonlyArray<TelemetryHost>,
): ReadonlyArray<TelemetryHost> => [];

export const reviewedRaises = (
  _tier: TelemetryTier,
  _hosts: ReadonlyArray<TelemetryHost>,
): ReadonlyArray<TelemetryHost> => [];

export function initialRaiseSelection(
  _tier: TelemetryTier,
  _local: TelemetryTier | null,
  _hosts: ReadonlyArray<TelemetryHost>,
): ReadonlySet<EnvironmentId> {
  return new Set();
}

export type TelemetryUnchangedReason =
  | Exclude<TelemetryHostState, "editable">
  | "same"
  | "not_selected";

export interface TelemetryChangePlan {
  readonly tier: TelemetryTier;
  readonly writes: ReadonlyArray<{
    readonly host: TelemetryHost;
    readonly raise: boolean;
  }>;
  readonly unchanged: ReadonlyArray<{
    readonly host: TelemetryHost;
    readonly reason: TelemetryUnchangedReason;
  }>;
}

export function planTelemetryChange(
  _tier: TelemetryTier,
  hosts: ReadonlyArray<TelemetryHost>,
  _selectedRaises: ReadonlySet<EnvironmentId> = new Set(),
): TelemetryChangePlan {
  return {
    tier: "off",
    writes: [],
    unchanged: hosts.map((host) => ({
      host,
      reason: host.state === "editable" ? "same" : host.state,
    })),
  };
}

export function telemetryChangeStep(
  _tier: TelemetryTier,
  _local: TelemetryTier | null,
  _hosts: ReadonlyArray<TelemetryHost>,
  _unsaved = false,
): "none" | "confirm_off" | "review" | "apply" {
  return "none";
}

type TimedTelemetryChoice = Required<TelemetryChoice> & { readonly updatedAt: string };

export function planTelemetrySync(
  _local: TelemetryChoice,
  _hosts: ReadonlyArray<TelemetryHost>,
): {
  readonly local: TimedTelemetryChoice | undefined;
  readonly writes: ReadonlyArray<{
    readonly host: TelemetryHost;
    readonly choice: TimedTelemetryChoice;
  }>;
} {
  return { local: undefined, writes: [] };
}

export interface TelemetryChangeResult {
  readonly plan: TelemetryChangePlan;
  readonly localSaved: boolean;
  readonly failed: ReadonlyArray<TelemetryHost>;
}

export interface TelemetryFleetPlatform {
  readonly registry: AtomRegistry.AtomRegistry;
  readonly hostsAtom: Atom.Atom<ReadonlyArray<TelemetryHost>>;
  readonly writeHost: (
    environmentId: EnvironmentId,
    input: ServerSetTelemetryTierInput,
  ) => Promise<TelemetryTier | undefined>;
  readonly readLocal: () => LocalTelemetryChoice;
  readonly subscribeLocal: (listener: () => void) => () => void;
  readonly saveLocal: (choice: TimedTelemetryChoice) => Promise<boolean>;
  readonly applyLocalEffects: (tier: TelemetryTier | null) => void;
}

export function createTelemetryFleet(platform: TelemetryFleetPlatform) {
  return {
    hostsAtom: platform.hostsAtom,
    async apply(
      _tier: TelemetryTier,
      _options: { readonly selectedRaises?: ReadonlySet<EnvironmentId> } = {},
    ): Promise<TelemetryChangeResult> {
      return {
        plan: { tier: "off", writes: [], unchanged: [] },
        localSaved: true,
        failed: [],
      };
    },
    localTier: (): TelemetryTier | null => "off",
    subscribeLocalTier(_listener: () => void): () => void {
      return () => {};
    },
    hasUnsavedReduction: (): boolean => false,
    changeStep: (_tier: TelemetryTier): "none" | "confirm_off" | "review" | "apply" => "none",
    start(): () => void {
      platform.applyLocalEffects("off");
      return () => {};
    },
  };
}

export type TelemetryFleet = ReturnType<typeof createTelemetryFleet>;

export type TelemetryHostServerConfig = Pick<
  ServerConfig,
  "environment" | "observability" | "settings"
>;
