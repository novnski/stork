#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HostProcess from "@novnski/shared/HostProcess";
import { fromYaml } from "@novnski/shared/schemaYaml";
import { compareSemverVersions, parseSemver } from "@novnski/shared/semver";
import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import desktop from "../apps/desktop/package.json" with { type: "json" };

class PersonalReleaseError extends Schema.TaggedError<PersonalReleaseError>()(
  "PersonalReleaseError",
  { message: Schema.String },
) {}

const decodeManifest = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Struct({ version: Schema.String })),
);
const encodeManifest = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));
const repository = "novnski/stork";
const LEGACY_INSTALLED_APP = "/Applications/Acvila (Beta).app";
const decodeFeed = Schema.decodeEffect(
  fromYaml(
    Schema.Struct({
      provider: Schema.Literal("github"),
      owner: Schema.String,
      repo: Schema.String,
      updaterCacheDirName: Schema.Literal("acvila-personal-updater"),
    }),
  ),
);

const checksum = Effect.fn("personalRelease.checksum")(function* (file: string, bits: 1 | 512) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const output = yield* spawner.string(
    ChildProcess.make("/usr/bin/shasum", ["-a", String(bits), file]),
  );
  const hex = output.split(" ")[0] ?? "";
  if (!/^[a-f0-9]+$/.test(hex) || hex.length !== (bits === 1 ? 40 : 128)) {
    return yield* new PersonalReleaseError({ message: "Could not read the file checksum." });
  }
  return hex;
});

const run = Effect.fn("personalRelease.run")(function* (
  program: string,
  args: ReadonlyArray<string>,
  env: Record<string, string> = {},
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const code = yield* spawner.exitCode(
    ChildProcess.make(program, args, {
      env,
      extendEnv: true,
      stdout: "inherit",
      stderr: "inherit",
    }),
  );
  if (Number(code) !== 0) {
    return yield* new PersonalReleaseError({
      message: `${program} failed with exit code ${code}.`,
    });
  }
});

export const releasePersonalMac = Effect.fn("personalRelease.publish")(function* (input: {
  readonly installed: Option.Option<string>;
  readonly notes: string;
}) {
  if ((yield* HostProcess.Platform) !== "darwin" || (yield* HostProcess.Architecture) !== "arm64") {
    return yield* new PersonalReleaseError({
      message: "Personal releases require an Apple Silicon Mac.",
    });
  }
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const home = yield* HostProcess.HomeDirectory;
  const base = yield* Config.String("ACVILA_HOME").pipe(
    Config.withDefault(path.join(home, ".acvila")),
  );
  const directory = path.resolve(base, "updates/mac-arm64");
  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
  const lock = path.join(directory, ".release-lock");
  yield* Effect.acquireRelease(fs.makeDirectory(lock), () =>
    fs.remove(lock, { recursive: true }).pipe(Effect.orDie),
  );
  const work = yield* fs.makeTempDirectoryScoped({ directory, prefix: ".stage-" });
  const manifest = path.join(directory, "latest-mac.yml");
  const readVersion = (bundle: string) =>
    spawner
      .string(
        ChildProcess.make("/usr/bin/plutil", [
          "-extract",
          "CFBundleShortVersionString",
          "raw",
          "-o",
          "-",
          path.join(bundle, "Contents/Info.plist"),
        ]),
      )
      .pipe(Effect.map((s) => s.trim()));
  const defaultInstalled = `/Applications/${desktop.productName}.app`;
  let installed = defaultInstalled;
  if (Option.isSome(input.installed)) {
    installed = path.resolve(input.installed.value);
  } else if (
    !(yield* fs.exists(defaultInstalled)) &&
    defaultInstalled !== LEGACY_INSTALLED_APP &&
    (yield* fs.exists(LEGACY_INSTALLED_APP))
  ) {
    yield* Console.log(
      `Reading signing identity and version from legacy bundle ${LEGACY_INSTALLED_APP} (${defaultInstalled} not found).`,
    );
    installed = LEGACY_INSTALLED_APP;
  }
  const installedVersion = yield* readVersion(installed);
  const previous = (yield* fs.exists(manifest))
    ? (yield* decodeManifest(yield* fs.readFileString(manifest))).version
    : installedVersion;
  const latestTag = yield* spawner.string(
    ChildProcess.make("gh", ["api", `repos/${repository}/releases/latest`, "--jq", ".tag_name"]),
  );
  const versions = [
    installedVersion,
    previous,
    desktop.version,
    latestTag.trim().replace(/^v/, ""),
  ];
  if (!versions.every((v) => /^\d+\.\d+\.\d+$/.test(v))) {
    return yield* new PersonalReleaseError({
      message: "Expected stable versions in the app, local builds and latest GitHub release.",
    });
  }
  const current = parseSemver(versions.sort(compareSemverVersions).at(-1) ?? "");
  if (!current)
    return yield* new PersonalReleaseError({ message: "Cannot determine current version." });
  const version = `${current.major}.${current.minor}.${current.patch + 1}`;
  const prefix = path.join(work, "certificate-");
  yield* run("/usr/bin/codesign", ["--verify", "--deep", "--strict", installed]);
  yield* run("/usr/bin/codesign", ["-d", `--extract-certificates=${prefix}`, installed]);
  if (!(yield* fs.exists(`${prefix}0`))) {
    return yield* new PersonalReleaseError({
      message:
        "The installed app has no signing certificate. A personal release needs an Apple Development build.",
    });
  }
  // Keychain identifies the signing certificate by the SHA-1 fingerprint of its public DER.
  const identity = (yield* checksum(`${prefix}0`, 1)).toUpperCase();
  const identities = yield* spawner.string(
    ChildProcess.make("/usr/bin/security", ["find-identity", "-v", "-p", "codesigning"]),
  );
  const signature = yield* spawner.string(
    ChildProcess.make("/usr/bin/codesign", ["-d", "-r-", installed]),
    { includeStderr: true },
  );
  const requirement = /^designated => (.+)$/m.exec(signature)?.[1];
  if (!requirement || !identities.includes(`${identity} "Apple Development:`)) {
    return yield* new PersonalReleaseError({
      message:
        "The installed app's Apple Development identity is unavailable. The release was not signed.",
    });
  }
  yield* Console.log(`Building Acvila ${version} with the installed app's signing identity.`);
  yield* run(
    "node",
    [
      "scripts/build-desktop-artifact.ts",
      "--platform",
      "mac",
      "--arch",
      "arm64",
      "--target",
      "dir",
      "--build-version",
      version,
      "--output-dir",
      work,
    ],
    {
      ACVILA_DESKTOP_PERSONAL_RELEASE: "true",
      ACVILA_DESKTOP_UPDATE_REPOSITORY: repository,
      ACVILA_DESKTOP_LOCAL_IDENTITY: identity,
      ACVILA_DESKTOP_SIGNED: "false",
      ACVILA_DESKTOP_SKIP_BUILD: "false",
    },
  );
  const appName = `${desktop.productName}.app`;
  const app = path.join(work, "mac-arm64", appName);
  const file = `Acvila-${version}-arm64.zip`;
  const zip = path.join(work, file);
  const verify = (bundle: string) =>
    run("/usr/bin/codesign", ["--verify", "--strict", "--deep", `-R=${requirement}`, bundle]);
  yield* verify(app);
  const config = yield* decodeFeed(
    yield* fs.readFileString(path.join(app, "Contents/Resources/app-update.yml")),
  );
  if ((yield* readVersion(app)) !== version || `${config.owner}/${config.repo}` !== repository) {
    return yield* new PersonalReleaseError({
      message: "Packaged version or GitHub update repository does not match.",
    });
  }
  yield* run("/usr/bin/ditto", ["-c", "-k", "--keepParent", app, zip]);
  const unpacked = path.join(work, "verify");
  yield* run("/usr/bin/ditto", ["-x", "-k", zip, unpacked]);
  yield* verify(path.join(unpacked, appName));
  const sha512 = Buffer.from(yield* checksum(zip, 512), "hex").toString("base64");
  const size = Number((yield* fs.stat(zip)).size);
  const metadata = {
    version,
    files: [{ url: file, sha512, size }],
    path: file,
    sha512,
    releaseDate: DateTime.formatIso(yield* DateTime.now),
    // GitHub's Atom title can lag the latest tag. Keep the notes tied to this offer.
    releaseName: `Acvila ${version}`,
    releaseNotes: input.notes,
  };
  const staged = path.join(work, "latest-mac.yml");
  yield* fs.writeFileString(staged, yield* encodeManifest(metadata));
  // The watcher observes only the final rename. A failed build leaves the last feed intact.
  yield* fs.rename(zip, path.join(directory, file));
  yield* fs.rename(staged, manifest);
  yield* Console.log(
    `Built ${version} in ${directory}. Attach ${file} and latest-mac.yml to the v${version} release on ${repository}.`,
  );
  // Keep the previous ZIP available for a download that started just before publication.
  for (const name of yield* fs.readDirectory(directory)) {
    const old = /^Acvila-(\d+\.\d+\.\d+)-arm64\.zip$/.exec(name)?.[1];
    if (old && compareSemverVersions(old, previous) < 0 && old !== installedVersion) {
      yield* fs
        .remove(path.join(directory, name))
        .pipe(Effect.catch(() => Console.warn(`Could not remove older release ${name}.`)));
    }
  }
});

const command = Command.make(
  "release-personal-mac",
  {
    installed: Flag.String("installed").pipe(
      Flag.withDescription(
        `Path to the installed app bundle (defaults to /Applications/${desktop.productName}.app, falling back to ${LEGACY_INSTALLED_APP}).`,
      ),
      Flag.optional,
    ),
    notes: Flag.String("notes").pipe(
      Flag.withDescription("Release notes shown in the sidebar."),
      Flag.withDefault(""),
    ),
  },
  releasePersonalMac,
);

if (import.meta.main) {
  Command.run(command, { version: desktop.version }).pipe(
    Effect.scoped,
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
