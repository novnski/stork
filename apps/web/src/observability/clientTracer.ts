import * as Layer from "effect/Layer";
import * as Tracer from "effect/Tracer";

import { randomUUID } from "../lib/utils";

/** `service.instance.id` for this page load. */
export const serviceInstanceId = randomUUID();

export function setDelegate(_next: Tracer.Tracer | null): void {}

export function hasDelegate(): boolean {
  return false;
}

export const layer = Layer.succeed(
  Tracer.Tracer,
  Tracer.make({
    span(options) {
      return new Tracer.NativeSpan(options);
    },
  }),
);
