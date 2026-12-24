import type { ServerObservability } from "@novnski/contracts/server";
import * as Effect from "effect/Effect";
import * as Tracer from "effect/Tracer";
import type * as OtlpTracer from "effect/observability/OtlpTracer";

type UploadPolicy = NonNullable<ServerObservability["browserTraceUpload"]>;

/**
 * Remote OTLP trace export is disabled. Returns a local native tracer that drops spans
 * without queueing, persisting, or sending network requests.
 */
export function makeBrowserTraceExporter(_options: {
  readonly url: string;
  readonly resource: Parameters<typeof OtlpTracer.make>[0]["resource"];
  readonly exportIntervalMs: number;
  readonly subscribe: (update: (policy: UploadPolicy | null) => void) => () => void;
  readonly subscribePageHidden: (update: (hidden: boolean) => void) => () => void;
  readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}): Effect.Effect<Tracer.Tracer> {
  return Effect.succeed(
    Tracer.make({
      span(input) {
        return new Tracer.NativeSpan(input);
      },
    }),
  );
}
