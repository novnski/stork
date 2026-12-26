import type {
  TelemetryLockedError,
  ServerSetTelemetryTierInput,
  ServerTelemetryStatus,
} from "@novnski/contracts/server";
import type { ServerSettingsError } from "@novnski/contracts/settings";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";

import type { TelemetryOwner } from "./Identify.ts";

/**
 * An automatic error report: closed codes and app frames, never a message or a stack. Callers
 * take the frames from the stack with `extractAppStackFrames`.
 */
export interface AnalyticsErrorReport {
  readonly runtime: "server" | "web" | "desktop";
  readonly source: string;
  readonly errorTag: string;
  readonly appFrames?: ReadonlyArray<string> | undefined;
  readonly provider?: string | undefined;
  readonly rawModel?: string | undefined;
}

const DISABLED_STATUS: ServerTelemetryStatus = {
  effectiveTier: "off",
  configuredTier: "off",
};

export class AnalyticsService extends Context.Service<
  AnalyticsService,
  {
    /** This host's tier and any lock or pause. */
    readonly status: Effect.Effect<ServerTelemetryStatus>;
    /** Emits the status now and after each change, for clients that show it. */
    readonly statusChanges: Stream.Stream<ServerTelemetryStatus>;

    /**
     * Whether the event was queued to send. Always false because telemetry is disabled.
     */
    readonly record: (
      event: string,
      properties?: Readonly<Record<string, unknown>>,
    ) => Effect.Effect<boolean>;

    /** No-op: error telemetry is disabled. */
    readonly recordError: (report: AnalyticsErrorReport) => Effect.Effect<boolean>;

    /** No-op: telemetry is permanently disabled and always reports `off`. */
    readonly setTier: (
      input: ServerSetTelemetryTierInput,
    ) => Effect.Effect<ServerTelemetryStatus, TelemetryLockedError | ServerSettingsError>;

    readonly flush: Effect.Effect<void>;

    /** No-op: owner telemetry is disabled. */
    readonly recordOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void>;

    /** No-op: owner telemetry is disabled. */
    readonly watchOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void, never, Scope.Scope>;
  }
>()("acvila/telemetry/AnalyticsService") {}

const noopAnalyticsService = AnalyticsService.of({
  status: Effect.succeed(DISABLED_STATUS),
  statusChanges: Stream.empty,
  record: Effect.fn("AnalyticsService.record")(() => Effect.succeed(false)),
  recordError: Effect.fn("AnalyticsService.recordError")(() => Effect.succeed(false)),
  setTier: Effect.fn("AnalyticsService.setTier")(() => Effect.succeed(DISABLED_STATUS)),
  flush: Effect.void,
  recordOwners: Effect.fn("AnalyticsService.recordOwners")(() => Effect.void),
  watchOwners: Effect.fn("AnalyticsService.watchOwners")(() => Effect.void),
});

/** @public */
export const make = Effect.succeed(noopAnalyticsService);

export const layer = Layer.succeed(AnalyticsService, noopAnalyticsService);
