import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  ACVILA_PROJECT_FILE_NAME,
  type AcvilaProjectFile,
} from "@novnski/contracts/acvilaProjectFile";
import { AcvilaProjectFileFromJson } from "@novnski/shared/acvilaProjectFile";

const decodeAcvilaProjectFileJson = Schema.decodeEffect(AcvilaProjectFileFromJson);

export class AcvilaProjectFileLoadError extends Schema.TaggedError<AcvilaProjectFileLoadError>()(
  "AcvilaProjectFileLoadError",
  {
    operation: Schema.Literals(["read", "decode"]),
    workspaceRoot: Schema.String,
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to ${this.operation} ${ACVILA_PROJECT_FILE_NAME} at ${this.filePath}.`;
  }
}

export class AcvilaProjectFileLoader extends Context.Service<
  AcvilaProjectFileLoader,
  {
    /** Never fails; missing/unreadable/invalid files return none, with warnings for invalid files. */
    readonly load: (workspaceRoot: string) => Effect.Effect<Option.Option<AcvilaProjectFile>>;
  }
>()("acvila/project/AcvilaProjectFileLoader") {}

const logAcvilaProjectFileLoadError = (error: AcvilaProjectFileLoadError) =>
  Effect.logWarning(error).pipe(
    Effect.annotateLogs({
      operation: error.operation,
      workspaceRoot: error.workspaceRoot,
      filePath: error.filePath,
      errorTag: error._tag,
    }),
  );

/** @public */
export const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const load: AcvilaProjectFileLoader["Service"]["load"] = Effect.fn(
    "AcvilaProjectFileLoader.load",
  )(function* (workspaceRoot) {
    const filePath = path.join(workspaceRoot, ACVILA_PROJECT_FILE_NAME);
    const raw = yield* fileSystem.readFileString(filePath).pipe(
      Effect.asSome,
      Effect.catchTags({
        PlatformError: (error) =>
          error.reason._tag === "NotFound"
            ? Effect.succeed(Option.none<string>())
            : logAcvilaProjectFileLoadError(
                new AcvilaProjectFileLoadError({
                  operation: "read",
                  workspaceRoot,
                  filePath,
                  cause: error,
                }),
              ).pipe(Effect.as(Option.none<string>())),
      }),
    );
    if (Option.isNone(raw)) {
      return Option.none<AcvilaProjectFile>();
    }
    return yield* decodeAcvilaProjectFileJson(raw.value).pipe(
      Effect.asSome,
      Effect.catchTags({
        SchemaError: (error) =>
          logAcvilaProjectFileLoadError(
            new AcvilaProjectFileLoadError({
              operation: "decode",
              workspaceRoot,
              filePath,
              cause: error,
            }),
          ).pipe(Effect.as(Option.none<AcvilaProjectFile>())),
      }),
    );
  });

  return AcvilaProjectFileLoader.of({ load });
});

export const layer = Layer.effect(AcvilaProjectFileLoader, make);
