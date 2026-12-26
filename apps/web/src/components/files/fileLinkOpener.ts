import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { createContext } from "react";

import { useRightPanelStore } from "../../rightPanelStore";

type FileLinkOpener = (
  threadRef: ScopedThreadRef,
  relativePath: string,
  line: number | undefined,
  endLine?: number,
) => void;

export const openFileLinkInPanel: FileLinkOpener = (threadRef, relativePath, line, endLine) => {
  const { openFile } = useRightPanelStore.getState();
  if (endLine === undefined) openFile(threadRef, relativePath, line);
  else openFile(threadRef, relativePath, line, "kept", endLine);
};

/** The side panel, unless the surface hosts the file dialog: a link elsewhere would open nothing. */
export const FileLinkOpenerContext = createContext<FileLinkOpener>(openFileLinkInPanel);
