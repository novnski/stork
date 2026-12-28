import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Electron from "electron";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import { MacPermissionHelper } from "./MacPermissionHelper.ts";
import type { MacPermissionAction, MacPermissionStatus } from "@novnski/contracts/ipc";
import { MAC_PERMISSION_SETTINGS_URLS, type MacPermission } from "./MacPermission.ts";

export class MacPermissions extends Context.Service<
  MacPermissions,
  {
    readonly showHelper: (
      permission: MacPermission,
      owner: Electron.BrowserWindow | null,
      isGranted?: () => boolean | Promise<boolean>,
    ) => Effect.Effect<void>;
  }
>()("@novnski/desktop/permissions/MacPermissions") {}

class MacPermissionHelperError extends Schema.TaggedError<MacPermissionHelperError>()(
  "MacPermissionHelperError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return "Could not show the permission helper.";
  }
}

export const layer = Layer.effect(
  MacPermissions,
  Effect.gen(function* () {
    const environment = yield* DesktopEnvironment.DesktopEnvironment;
    const path = yield* Path.Path;
    const helper = new MacPermissionHelper();
    yield* Effect.addFinalizer(() => Effect.sync(() => helper.close()));
    return MacPermissions.of({
      showHelper: Effect.fn("MacPermissions.showHelper")(function* (permission, owner, isGranted) {
        if (environment.platform !== "darwin" || !environment.isPackaged) return;
        yield* Effect.tryPromise({
          try: () =>
            helper.show(
              permission,
              path.join(environment.dirname, "mac-permission-preload.cjs"),
              owner,
              environment.resolveResourcePathCandidates("icon.png"),
              isGranted,
            ),
          catch: (cause) => new MacPermissionHelperError({ cause }),
        }).pipe(
          Effect.catch((cause) => Effect.logWarning("Could not show permission helper", cause)),
        );
      }),
    });
  }),
);

export class MacAccessError extends Schema.TaggedError<MacAccessError>()("MacAccessError", {
  cause: Schema.Defect(),
}) {}

const request = <T>(operation: () => Promise<T>) =>
  Effect.tryPromise({ try: operation, catch: (cause) => new MacAccessError({ cause }) });

export function readAccess(): MacPermissionStatus {
  const preferences = Electron.systemPreferences;
  return {
    accessibility: preferences.isTrustedAccessibilityClient(false) ? "granted" : "unknown",
    screen: preferences.getMediaAccessStatus("screen"),
    microphone: preferences.getMediaAccessStatus("microphone"),
    camera: preferences.getMediaAccessStatus("camera"),
  };
}

export async function promptForScreenAccess() {
  await Electron.desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 1, height: 1 },
  });
}

const privacyPanes = {
  microphone: "Microphone",
  camera: "Camera",
  files: "FilesAndFolders",
  automation: "Automation",
  "local-network": "LocalNetwork",
  calendars: "Calendars",
  speech: "SpeechRecognition",
} as const;

export const requestAccess = Effect.fn("MacPermissions.requestAccess")(function* (
  action: Exclude<MacPermissionAction, "status" | "restart">,
) {
  const owner = Electron.BrowserWindow.getFocusedWindow();
  const preferences = Electron.systemPreferences;
  if (action === "accessibility" || action === "screen") {
    const permission = action === "screen" ? "screen-recording" : "accessibility";
    if (action === "accessibility") {
      if (preferences.isTrustedAccessibilityClient(true)) return;
    } else {
      if (preferences.getMediaAccessStatus("screen") === "not-determined") {
        yield* request(promptForScreenAccess).pipe(Effect.ignore);
      }
      if (preferences.getMediaAccessStatus("screen") === "granted") return;
    }
    yield* request(() => Electron.shell.openExternal(MAC_PERMISSION_SETTINGS_URLS[permission]));
    const permissions = yield* MacPermissions;
    yield* permissions.showHelper(permission, owner);
    return;
  }
  if (action === "microphone" || action === "camera") {
    const status = preferences.getMediaAccessStatus(action);
    if (status === "granted" || status === "restricted") return;
    if (status === "not-determined") {
      yield* request(() => preferences.askForMediaAccess(action));
      return;
    }
  }
  yield* request(() =>
    Electron.shell.openExternal(
      `x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_${privacyPanes[action]}`,
    ),
  );
});
