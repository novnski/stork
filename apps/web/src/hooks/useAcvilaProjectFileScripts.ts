import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import {
  ACVILA_PROJECT_FILE_NAME,
  type AcvilaProjectFile,
  type AcvilaProjectFileScript,
} from "@novnski/contracts/acvilaProjectFile";
import { parseAcvilaProjectFile } from "@novnski/shared/acvilaProjectFile";

import { useProjectFileQuery } from "~/components/files/projectFilesQueryState";

const NO_SCRIPTS: ReadonlyArray<AcvilaProjectFileScript> = [];

export interface AcvilaProjectFileState {
  status: "loading" | "missing" | "invalid" | "valid";
  file: AcvilaProjectFile | null;
  scripts: ReadonlyArray<AcvilaProjectFileScript>;
  refresh: () => void;
}

export function useAcvilaProjectFileState(
  environmentId: EnvironmentId,
  cwd: string | null,
): AcvilaProjectFileState {
  const query = useProjectFileQuery(
    environmentId,
    cwd ?? "",
    ACVILA_PROJECT_FILE_NAME,
    cwd !== null,
  );
  const contents = query.data && !query.data.truncated ? query.data.contents : null;
  const isPending = query.isPending;
  const refresh = query.refresh;
  if (contents === null) {
    return {
      status: isPending ? "loading" : "missing",
      file: null,
      scripts: NO_SCRIPTS,
      refresh,
    } as const;
  }
  const file = parseAcvilaProjectFile(contents);
  if (file === null) {
    return { status: "invalid", file: null, scripts: NO_SCRIPTS, refresh } as const;
  }
  return { status: "valid", file, scripts: file.scripts ?? NO_SCRIPTS, refresh } as const;
}
