import { resolveFilesystemReadAccess } from "@novnski/client-runtime/state/filesystem";
import { isScratchProject } from "@novnski/client-runtime/state/projects";
import type { EnvironmentProject } from "@novnski/client-runtime/state/shell";
import type { ProjectReadFileResult } from "@novnski/contracts/project";
import { DEFAULT_SERVER_SETTINGS } from "@novnski/contracts/settings";
import { ACVILA_PROJECT_FILE_NAME } from "@novnski/contracts/acvilaProjectFile";
import { resolveNewThreadEnvMode, resolveProjectSettings } from "@novnski/shared/projectSettings";
import { parseAcvilaProjectFile } from "@novnski/shared/acvilaProjectFile";

import { useMessages } from "gt-react-native";

import { useEnvironmentServerConfig } from "../../state/entities";
import { useEnvironmentConnection } from "../../state/presentation";
import { useProjectHasThreads } from "../../state/project-has-threads";
import { projectEnvironment } from "../../state/projects";
import { useEnvironmentQuery } from "../../state/query";
import { environmentSession } from "../../state/session";

/**
 * A project's new-task defaults: server settings merged with its acvila.json. The
 * new-task flow and the home pending-drafts list both read the default
 * workspace mode here, so a draft that never picked one shows what it sends.
 * Every read is a shared per-environment or per-project atom.
 */
export function useNewTaskProjectDefaults(project: EnvironmentProject | null) {
  const m = useMessages();
  const serverConfig = useEnvironmentServerConfig(project?.environmentId ?? null);
  const isScratch =
    project !== null && isScratchProject(project, serverConfig?.scratchWorkspaceRoot);
  const hasWorkspace = project !== null && project.workspaceRoot !== "";
  const fileAccessSession = useEnvironmentQuery(
    hasWorkspace ? environmentSession.sessionStateAtom(project.environmentId) : null,
  );
  const fileEnvironment = useEnvironmentConnection(project?.environmentId ?? null);
  const fileAccess = resolveFilesystemReadAccess(
    {
      isCatalogReady: fileEnvironment.isReady,
      connection: fileEnvironment.connection,
      session: fileAccessSession.data,
      sessionError: fileAccessSession.error,
    },
    m,
  );
  const fileAccessPending = hasWorkspace && fileAccess.isPending;
  const acvilaProjectFileQuery = useEnvironmentQuery(
    fileAccess.canReadFiles && hasWorkspace
      ? projectEnvironment.readFile({
          environmentId: project.environmentId,
          input: {
            cwd: project.workspaceRoot,
            relativePath: ACVILA_PROJECT_FILE_NAME,
            allowMissing: true,
          },
        })
      : null,
  );
  const acvilaProjectFileData = acvilaProjectFileQuery.data as ProjectReadFileResult | null;
  const acvilaProjectFile =
    acvilaProjectFileData === null ||
    acvilaProjectFileData.exists === false ||
    acvilaProjectFileData.truncated
      ? null
      : parseAcvilaProjectFile(acvilaProjectFileData.contents);
  const projectSettings = resolveProjectSettings(
    serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS,
    project?.id ?? null,
    project,
    acvilaProjectFile,
  );
  const projectHasThreads = useProjectHasThreads(project);
  const defaultWorkspaceMode = isScratch
    ? "local"
    : resolveNewThreadEnvMode({
        projectSettings,
        workspaceRoot: project?.workspaceRoot ?? null,
        newProjectsRoot: serverConfig?.newProjectsRoot,
        projectHasThreads,
      });
  // While acvila.json loads, the environment default is provisional; acvila.json may replace it.
  const defaultWorkspaceModeSettled =
    projectSettings.sources.defaultThreadEnvMode !== "environment" ||
    (!acvilaProjectFileQuery.isPending && !fileAccessPending);
  const retryFailedProjectFile = () => {
    if (acvilaProjectFileQuery.error !== null && !acvilaProjectFileQuery.isPending) {
      acvilaProjectFileQuery.refresh();
    }
  };
  return {
    serverConfig,
    isScratch,
    projectSettings,
    defaultWorkspaceMode,
    defaultWorkspaceModeSettled,
    retryFailedProjectFile,
  };
}
