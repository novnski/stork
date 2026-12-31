import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@novnski/client-runtime/environment";
import { chatScreenStatus } from "@novnski/client-runtime/state/chat-header-status";
import type { EnvironmentThreadShell } from "@novnski/client-runtime/state/shell";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import { AuthOrchestrationOperateScope } from "@novnski/contracts/auth";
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
import { serverEnvironment, useEnvironmentScope } from "../../state/server.ts";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads.ts";
import { useFloatingBottom } from "../../ui/bottomInsets.ts";
import { EmptySection } from "../../ui/EmptySection.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ProviderIcon } from "../modelPicker/ProviderIcon.tsx";
import { useNowMinuteMs } from "../usage/UsageLimits.tsx";
import { ActivityTurnCard } from "./ActivityFeed.tsx";
import { BackgroundWorkLines } from "./ThreadBackgroundWorkScreen.tsx";
import { ThreadLibrary } from "./ThreadLibrary.tsx";

/** Who this chat is with, as a messaging app opens a contact. */
function ContactCard({ shell }: { readonly shell: EnvironmentThreadShell }) {
  const theme = useTheme();
  const m = useMessages();
  const providers = useAtomValue(serverEnvironment.providersValueAtom(shell.environmentId));
  const provider = providers?.find((entry) => entry.instanceId === shell.providerInstanceId);
  const { label, tone } = chatScreenStatus(shell, m, useNowMinuteMs());
  const toneColor = {
    live: theme.primaryText,
    attention: theme.warning,
    problem: theme.danger,
    quiet: theme.muted,
  }[tone];
  return (
    <View layout={{ alignItems: "center", gap: 2, paddingHorizontal: 16, paddingVertical: 8 }}>
      <View
        layout={{
          width: 64,
          height: 64,
          marginBottom: 8,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
        }}
        style={{
          background: theme.groupedCard,
          borderColor: theme.borderSubtle,
          cornerRadius: 32,
        }}
      >
        {provider ? (
          <ProviderIcon driver={provider.driver} iconUrl={provider.iconUrl} size={32} />
        ) : (
          <Icon name="robot" size={28} color={theme.iconMuted} />
        )}
      </View>
      <Text
        fontSize={18}
        lineHeight={24}
        fontWeight="semibold"
        color={theme.foreground}
        textAlign="center"
        numberOfLines={3}
      >
        {shell.title}
      </Text>
      {label ? (
        <Text fontSize={14} color={toneColor} textAlign="center">
          {label}
        </Text>
      ) : null}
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
  const canOperate = useEnvironmentScope(params.environmentId, AuthOrchestrationOperateScope);
  const hasBackgroundWork = (shell?.source.pendingBackgroundTasks?.length ?? 0) > 0;
  const footerBottom = useFloatingBottom(8);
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
          <View layout={{ gap: 16 }}>
            {shell ? <ContactCard shell={shell} /> : null}
            <View
              layout={{ borderWidth: 1, overflow: "hidden", paddingVertical: 4 }}
              style={{
                cornerRadius: 22,
                borderColor: theme.borderSubtle,
                background: theme.groupedCard,
              }}
            >
              {[
                {
                  icon: "folder",
                  title: m(msg("Files")),
                  open: () => navigation.push("ThreadFiles", threadRef),
                },
                {
                  icon: "file.diff",
                  title: m(msg("Changes")),
                  open: () => navigation.push("ThreadReview", threadRef),
                },
                {
                  icon: "arrow.triangle.branch",
                  title: m(msg("Git")),
                  open: () => navigation.push("GitOverview", threadRef),
                },
                {
                  icon: "robot",
                  title: m(msg("Agents")),
                  open: () => navigation.push("ThreadAgents", threadRef),
                },
                {
                  icon: "calendar.badge.clock",
                  title: m(msg("Automations")),
                  open: () => openAppLink({ kind: "settings", screen: { name: "ScheduledTasks" } }),
                },
              ].map((item) => (
                <Pressable
                  key={item.title}
                  onPress={item.open}
                  layout={{
                    minHeight: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 16,
                  }}
                >
                  <Icon name={item.icon} size={18} color={theme.iconMuted} />
                  <Text fontSize={15} color={theme.foreground} layout={{ flex: 1, minWidth: 0 }}>
                    {item.title}
                  </Text>
                  <Icon name="chevron.right" size={12} color={theme.iconSubtle} />
                </Pressable>
              ))}
            </View>
            {params.workspaceRoot ? (
              <Text
                fontSize={12}
                numberOfLines={2}
                color={theme.muted}
                layout={{ paddingHorizontal: 16 }}
              >
                {params.workspaceRoot}
              </Text>
            ) : null}
          </View>
        ) : tab === "activity" ? (
          isWorking && !activity.turns.length ? (
            <Text fontSize={14} color={theme.muted}>
              {m(msg("Working…"))}
            </Text>
          ) : activity.turns.length === 0 ? (
            <EmptySection
              icon="list.bullet"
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
            icon="photo"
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
      {tab === "activity" && hasBackgroundWork ? (
        <View layout={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: footerBottom }}>
          <BackgroundWorkLines
            threadRef={threadRef}
            canOperate={canOperate}
            showBackground
            onClose={null}
          />
        </View>
      ) : null}
    </View>
  );
}
