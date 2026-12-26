import * as Option from "effect/Option";

export type JoinPath = (first: string, ...segments: string[]) => string;

function normalizeConfiguredBaseDir(acvilaHome: Option.Option<string>): Option.Option<string> {
  if (Option.isNone(acvilaHome)) {
    return Option.none();
  }
  const trimmed = acvilaHome.value.trim();
  return trimmed.length > 0 ? Option.some(trimmed) : Option.none();
}

export function resolveDesktopBaseDir(input: {
  readonly homeDirectory: string;
  readonly joinPath: JoinPath;
  readonly acvilaHome: Option.Option<string>;
}): string {
  return Option.getOrElse(normalizeConfiguredBaseDir(input.acvilaHome), () =>
    input.joinPath(input.homeDirectory, ".acvila"),
  );
}

export function resolveDesktopStateDir(input: {
  readonly baseDir: string;
  readonly isDevelopment: boolean;
  readonly joinPath: JoinPath;
  readonly acvilaHome: Option.Option<string>;
}): string {
  const useDevSubdir =
    input.isDevelopment && Option.isNone(normalizeConfiguredBaseDir(input.acvilaHome));
  return input.joinPath(input.baseDir, useDevSubdir ? "dev" : "userdata");
}
