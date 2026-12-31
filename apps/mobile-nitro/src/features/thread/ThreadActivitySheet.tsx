import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import { TurnItemId } from "@novnski/contracts/baseSchemas";
import { msg } from "gt-i18n";
import { useState } from "react";
import { useRoute, useNavigation, type StackNavigationProp } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { openAppLink } from "../../navigation/rootNavigation.ts";
import type { DetailRoutes } from "../../routes.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentServerConfigsAtom } from "../../state/threadList.ts";
import { threadRevealAtom } from "../../state/threadReveal.ts";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ActivityTurnCard } from "./ActivityFeed.tsx";
import { ThreadLibrary } from "./ThreadLibrary.tsx";

/** What a section says before it has anything to show. */
function EmptySection(props: { readonly title: string; readonly detail: string }) {
  const theme = useTheme();
  return (
    <View layout={{ alignItems: "center", gap: 6, paddingHorizontal: 32, paddingVertical: 40 }}>
      <Text fontSize={17} fontWeight="semibold" color={theme.foreground} textAlign="center">
        {props.title}
      </Text>
      <Text fontSize={14} color={theme.muted} textAlign="center" numberOfLines={0}>
        {props.detail}
      </Text>
    </View>
  );
}

export function ThreadActivitySheet() {
  const theme = useTheme();
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const m = useMessages();
  const params = useRoute().params as DetailRoutes["ThreadActivity"];
  const threadRef = scopeThreadRef(params.environmentId, params.threadId);
  const [tab, setTab] = useState<"activity" | "library" | "details">(params.initialTab);
  const [expandedTurns, setExpandedTurns] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const streams = useAtomValue(
    environmentServerConfigsAtom,
    (configs) =>
      configs.get(threadRef.environmentId)?.environment.capabilities.commandOutputStreaming ===
      true,
  );
  const items = useAtomValue(
    environmentThreadDetails.isolatedTimelineVisibleTurnItemsAtom(threadRef),
  );
  const shell = useAtomValue(environmentThreadShells.quietThreadShellAtom(threadRef));
  const activeRunId = shell?.source.activeRunId ?? null;
  const isWorking =
    activeRunId !== null ||
    shell?.source.status === "running" ||
    shell?.source.status === "starting";

  const activity = deriveThreadActivity(items, {
    activeRunId,
    isWorking,
    workspaceRoot: params.workspaceRoot ?? undefined,
    resolve: m,
  });

  const history = useAtomValue(environmentThreadDetails.historyAtom(threadRef));
  const showInChat = (itemId: TurnItemId) => {
    appAtomRegistry.set(threadRevealAtom(scopedThreadKey(threadRef)), itemId);
    navigation.goBack();
  };

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.sheet }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
        <SegmentedControl
          options={[
            { value: "details" as const, label: m(msg("Details")) },
            { value: "activity" as const, label: m(msg("Activity")) },
            { value: "library" as const, label: m(msg("Library")) },
          ]}
          selected={tab}
          onSelect={setTab}
        />
      </View>

      <ScrollPage
        key={tab}
        anchorsToEnd={tab === "activity"}
        gap={12}
        paddingTop={12}
        paddingBottom={28}
        paddingHorizontal={16}
        background={theme.sheet}
      >
        {tab === "details" ? (
          <View layout={{ gap: 8 }}>
            {params.workspaceRoot ? (
              <Text fontSize={13} numberOfLines={2} color={theme.muted}>
                {params.workspaceRoot}
              </Text>
            ) : null}
            <View
              layout={{ borderWidth: 1, overflow: "hidden" }}
              style={{ cornerRadius: 14, borderColor: theme.border, background: theme.groupedCard }}
            >
              {[
                { title: m(msg("Files")), open: () => navigation.push("ThreadFiles", threadRef) },
                {
                  title: m(msg("Changes")),
                  open: () => navigation.push("ThreadReview", threadRef),
                },
                { title: m(msg("Git")), open: () => navigation.push("GitOverview", threadRef) },
                { title: m(msg("Agents")), open: () => navigation.push("ThreadAgents", threadRef) },
                {
                  title: m(msg("Automations")),
                  open: () => openAppLink({ kind: "settings", screen: { name: "ScheduledTasks" } }),
                },
              ].map((item) => (
                <Pressable key={item.title} onPress={item.open} layout={{ padding: 14 }}>
                  <Text fontSize={15} color={theme.foreground}>
                    {item.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : tab === "activity" ? (
          isWorking && !activity.turns.length ? (
            <Text fontSize={14} color={theme.muted}>
              {m(msg("Working…"))}
            </Text>
          ) : activity.turns.length === 0 ? (
            <EmptySection
              title={m(msg("No activity yet"))}
              detail={m(msg("Everything the agent does for you shows up here, step by step."))}
            />
          ) : (
            activity.turns.map((turn) => {
              const expanded =
                expandedTurns.get(turn.key) ?? (turn.active || turn === activity.turns.at(-1));
              return (
                <ActivityTurnCard
                  key={turn.key}
                  turn={turn}
                  expanded={expanded}
                  onToggle={() =>
                    setExpandedTurns((current) => new Map(current).set(turn.key, !expanded))
                  }
                  threadRef={threadRef}
                  streams={streams}
                  onShowInChat={(itemId) => showInChat(TurnItemId.make(itemId))}
                />
              );
            })
          )
        ) : activity.uploads.length === 0 &&
          activity.viewedImages.length === 0 &&
          activity.sharedVisuals.length === 0 &&
          !history.hasMoreHistory ? (
          <EmptySection
            title={m(msg("No images yet"))}
            detail={m(msg("Pictures you send and everything the agent looks at collect here."))}
          />
        ) : (
          <ThreadLibrary
            activity={activity}
            threadRef={threadRef}
            history={history}
            onShowInChat={showInChat}
          />
        )}
      </ScrollPage>
    </View>
  );
}
