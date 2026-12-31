import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@novnski/client-runtime/errors";
import { scopedThreadKey } from "@novnski/client-runtime/environment";
import { runAtomCommand, squashAtomCommandFailure } from "@novnski/client-runtime/state/runtime";
import type { ThreadStructure } from "@novnski/client-runtime/state/shell";
import { isThreadWorking } from "@novnski/client-runtime/state/thread-inbox";
import { findRevertCheckpoint } from "@novnski/client-runtime/state/thread-checkpoints";
import { rewindFileRestore } from "@novnski/client-runtime/state/thread-repositories";
import {
  latestTurnUndoFromKey,
  latestTurnUndoKey,
  undoThreadTurn,
} from "@novnski/client-runtime/state/thread-rewind";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
import { CommandId, type RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import * as Option from "effect/Option";
import { msg } from "gt-i18n";
import { useMemo, useState } from "react";
import { Text } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { randomUUID } from "../../platform/native.ts";
import { readComposerDraft, restoreComposerDraft } from "../../state/composerDrafts.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import {
  environmentThreadDetails,
  environmentThreadShells,
  threadEnvironment,
} from "../../state/threads.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { showAlert } from "../../ui/uikit.ts";
import { queueComposerDraft } from "./Composer.tsx";

/** apps/mobile's UndoTurnButton: takes back the latest turn, and its prompt with it. */
export function UndoTurnButton(props: {
  readonly threadRef: ScopedThreadRef;
  /** The turn the receipt is for. */
  readonly runId: RunId;
}) {
  const { threadRef } = props;
  const { environmentId, threadId } = threadRef;
  const theme = useTheme();
  const m = useMessages();
  const [busy, setBusy] = useState(false);
  const { hasMoreHistory, gaps } = useAtomValue(environmentThreadDetails.historyAtom(threadRef));
  // The selector keys an atom, so it has to stay the same between renders.
  const selectUndo = useMemo(
    () => (structure: ThreadStructure | null) =>
      latestTurnUndoKey(structure, { hasMoreHistory, gaps }),
    [hasMoreHistory, gaps],
  );
  const undoKey = useAtomValue(environmentThreadDetails.structureValueAtom(threadRef, selectUndo));
  const shell = useAtomValue(environmentThreadShells.quietThreadShellAtom(threadRef));
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const provider = useAtomValue(serverEnvironment.providersValueAtom(environmentId))?.find(
    (candidate) => candidate.instanceId === shell?.providerInstanceId,
  );
  const undo = undoKey === null ? null : latestTurnUndoFromKey(undoKey);
  if (
    undo === null ||
    undo.runId !== props.runId ||
    shell === null ||
    !canOperate ||
    provider === undefined ||
    provider.supportsConversationRollback === false
  )
    return null;
  const disabled = busy || isThreadWorking(shell);

  const readProjection = () =>
    Option.getOrNull(appAtomRegistry.get(environmentThreadDetails.stateAtom(threadRef)).data);

  const rewind = async (restoreFiles: boolean) => {
    const { prompt, unrestored } = await undoThreadTurn({
      readProjection,
      subscribe: (onChange) =>
        appAtomRegistry.subscribe(environmentThreadDetails.stateAtom(threadRef), onChange),
      undo,
      restoreFiles,
      requestId: CommandId.make(randomUUID()),
      revert: async (command) => {
        const result = await runAtomCommand(
          appAtomRegistry,
          threadEnvironment.revertCheckpoint,
          { environmentId, input: { threadId, ...command } },
          { reportFailure: false },
        );
        if (result._tag === "Failure") throw squashAtomCommandFailure(result);
      },
    });
    const draftKey = scopedThreadKey(threadRef);
    restoreComposerDraft(draftKey, prompt.text, prompt.context?.records ?? []);
    queueComposerDraft(threadRef, readComposerDraft(draftKey).text, "append");
    if (unrestored.length > 0) {
      void showAlert(
        m(msg("Some repositories were not rewound")),
        m(
          msg`${{ repositories: unrestored.join(", ") }} had no snapshot from before this turn and keeps the changes.`,
        ),
      );
    }
  };

  const confirm = async () => {
    const projection = readProjection();
    const sentFiles =
      (projection?.messages.find((message) => message.id === undo.messageId)?.attachments.length ??
        0) > 0;
    const restoresFiles =
      projection !== null &&
      // The server refuses file restore outside an isolated worktree.
      shell.worktreePath !== null &&
      rewindFileRestore({
        projection,
        checkpoint: findRevertCheckpoint(projection, undo.turnCount),
        taskFolder: null,
      }) === "files";
    const choice = await showAlert(
      m(msg("Undo the last turn?")),
      [
        m(
          msg(
            "The chat goes back to before your last message, and its text returns to the composer.",
          ),
        ),
        ...(sentFiles ? [m(msg("Add its attachments again before you send it."))] : []),
        ...(restoresFiles
          ? [m(msg("Undoing file changes also undoes edits you made yourself since then."))]
          : []),
      ].join(" "),
      [
        { title: m(msg("Cancel")), style: "cancel" },
        { title: m(msg("Undo, keep file changes")) },
        ...(restoresFiles
          ? [{ title: m(msg("Undo file changes too")), style: "destructive" as const }]
          : []),
      ],
    );
    if (choice < 1) return;
    setBusy(true);
    void rewind(choice === 2)
      .catch((error: unknown) =>
        showAlert(m(msg("Could not undo")), thrownErrorMessage(error, m) ?? m(msg("Try again."))),
      )
      .finally(() => setBusy(false));
  };

  return (
    <Pressable
      disabled={disabled}
      onPress={() => void confirm()}
      layout={{ minHeight: 34, justifyContent: "center", paddingHorizontal: 14 }}
      style={{
        background: theme.secondaryButton,
        cornerRadius: 17,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text fontSize={14} fontWeight="medium" color={theme.secondaryButtonForeground}>
        {m(msg({ context: "verb, takes back what the last turn did" })`Undo`)}
      </Text>
    </Pressable>
  );
}
