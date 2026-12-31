import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@novnski/client-runtime/errors";
import { scopedThreadKey } from "@novnski/client-runtime/environment";
import { runAtomCommand, squashAtomCommandFailure } from "@novnski/client-runtime/state/runtime";
import { isThreadWorking } from "@novnski/client-runtime/state/thread-inbox";
import { findRevertCheckpoint } from "@novnski/client-runtime/state/thread-checkpoints";
import { rewindFileRestore } from "@novnski/client-runtime/state/thread-repositories";
import {
  latestTurnUndoFromKey,
  latestTurnUndoKey,
  type LatestTurnUndo,
  undoThreadTurn,
} from "@novnski/client-runtime/state/thread-rewind";
import type { ThreadStructure } from "@novnski/client-runtime/state/shell";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
import { CommandId, type RunId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import * as Option from "effect/Option";
import * as Haptics from "expo-haptics";
import { T, useGT, useMessages } from "gt-react-native";
import { useMemo, useState } from "react";
import { type AlertButton, Pressable } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { cn } from "../../lib/cn";
import { uuidv4 } from "../../lib/uuid";
import { appAtomRegistry } from "../../state/atom-registry";
import { useEnvironmentServerConfig, useQuietThreadShell } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { mergeComposerDraftContent } from "../../state/use-composer-drafts";
import { useThreadStructureValue } from "../../state/use-thread-detail";

/** Takes back the thread's latest turn, and puts its prompt back into the composer. */
export function UndoTurnButton(props: {
  readonly threadRef: ScopedThreadRef;
  /** The turn the receipt is for. */
  readonly runId: RunId;
}) {
  const { threadRef } = props;
  const { environmentId, threadId } = threadRef;
  const gt = useGT();
  const m = useMessages();
  const [busy, setBusy] = useState(false);
  const { hasMoreHistory, gaps } = useAtomValue(environmentThreadDetails.historyAtom(threadRef));
  // The selector keys an atom, so it has to stay the same between renders.
  const selectUndo = useMemo(
    () => (structure: ThreadStructure | null) =>
      latestTurnUndoKey(structure, { hasMoreHistory, gaps }),
    [hasMoreHistory, gaps],
  );
  const undoKey = useThreadStructureValue(threadRef, selectUndo);
  const shell = useQuietThreadShell(threadRef);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const provider = useEnvironmentServerConfig(environmentId)?.providers.find(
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

  const readProjection = () =>
    Option.getOrNull(appAtomRegistry.get(environmentThreadDetails.stateAtom(threadRef)).data);

  const rewind = async (target: LatestTurnUndo, restoreFiles: boolean) => {
    const { prompt, unrestored } = await undoThreadTurn({
      readProjection,
      subscribe: (onChange) =>
        appAtomRegistry.subscribe(environmentThreadDetails.stateAtom(threadRef), onChange),
      undo: target,
      restoreFiles,
      requestId: CommandId.make(uuidv4()),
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
    await mergeComposerDraftContent(scopedThreadKey(threadRef), {
      text: prompt.text,
      attachments: [],
      ...(prompt.context ? { context: prompt.context } : {}),
    });
    if (unrestored.length > 0) {
      Dialog.alert(
        gt`Some repositories were not rewound`,
        gt`${{ repositories: unrestored.join(", ") }} had no snapshot from before this turn and keeps the changes.`,
      );
    }
  };

  const takeBack = (target: LatestTurnUndo, restoreFiles: boolean) => {
    setBusy(true);
    void rewind(target, restoreFiles)
      .catch((error: unknown) =>
        Dialog.alert(gt`Could not undo`, thrownErrorMessage(error, m) ?? gt`Try again.`),
      )
      .finally(() => setBusy(false));
  };

  const confirm = () => {
    void Haptics.selectionAsync();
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
    const buttons: AlertButton[] = [
      { text: gt`Cancel`, style: "cancel" },
      { text: gt`Undo, keep file changes`, onPress: () => takeBack(undo, false) },
      ...(restoresFiles
        ? [
            {
              text: gt`Undo file changes too`,
              style: "destructive" as const,
              onPress: () => takeBack(undo, true),
            },
          ]
        : []),
    ];
    Dialog.alert(
      gt`Undo the last turn?`,
      [
        gt`The chat goes back to before your last message, and its text returns to the composer.`,
        ...(sentFiles ? [gt`Add its attachments again before you send it.`] : []),
        ...(restoresFiles
          ? [gt`Undoing file changes also undoes edits you made yourself since then.`]
          : []),
      ].join(" "),
      buttons,
    );
  };

  const disabled = busy || isThreadWorking(shell);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={confirm}
      className={cn(
        "min-h-10 items-center justify-center rounded-full bg-secondary px-4 active:opacity-70 android:min-h-12",
        disabled && "opacity-50",
      )}
    >
      <Text className="font-acvila-medium text-sm text-secondary-foreground">
        <T context="verb, takes back what the last turn did">Undo</T>
      </Text>
    </Pressable>
  );
}
