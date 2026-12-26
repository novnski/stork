import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

/**
 * Who an install belongs to, from strongest to weakest. `connect` is the Acvila
 * Connect account. `device` is a client device that connected.
 */
export const TelemetryOwnerSource = Schema.Literals(["connect", "device"]);
export type TelemetryOwnerSource = typeof TelemetryOwnerSource.Type;

export interface TelemetryOwner {
  readonly source: TelemetryOwnerSource;
  /** `hashTelemetryId` of the source's raw id. */
  readonly ownerId: string;
}

export class TelemetryAnonymousIdGenerationError extends Schema.TaggedError<TelemetryAnonymousIdGenerationError>()(
  "TelemetryAnonymousIdGenerationError",
  {
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to generate telemetry install ID for '${this.filePath}'.`;
  }
}

export class TelemetryAnonymousIdPersistenceError extends Schema.TaggedError<TelemetryAnonymousIdPersistenceError>()(
  "TelemetryAnonymousIdPersistenceError",
  {
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to persist telemetry install ID at '${this.filePath}'.`;
  }
}

/**
 * Telemetry identity is disabled; returns null IDs without reading or creating any file.
 */
export const getTelemetryIdentity: Effect.Effect<{
  readonly distinctId: string | null;
  readonly installId: string | null;
}> = Effect.succeed({ distinctId: null, installId: null });

/**
 * Owner telemetry is disabled; always returns an empty list.
 */
export const getServerOwners: Effect.Effect<ReadonlyArray<TelemetryOwner>> = Effect.succeed([]);
