import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@novnski/client-runtime/environment";
import { deriveThreadActivity } from "@novnski/client-runtime/work-log/thread-activity";
import { formatDuration } from "@novnski/shared/orchestrationTimingCopy";
import { msg, part, plural } from "gt-i18n";
import { useState } from "react";
import { useRoute } from "nitro-ui-navigation";
import { Text, View } from "nitro-ui-renderer";

import { ViewedImages } from "./ViewedImages.tsx";
import { TimelineHtmlRender } from "./HtmlRender.tsx";
import { TimelineMcpApp } from "./McpApp.tsx";
import { UserMessageMedia } from "./MessageAttachments.tsx";
import { useTimelineEmbedWidth } from "./embedWidth.ts";
import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads.ts";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";

export function ThreadActivitySheet() {
  const theme = useTheme();
  const m = useMessages();
  const params = useRoute().params as DetailRoutes["ThreadActivity"];
  const threadRef = scopeThreadRef(params.environmentId, params.threadId);
  const [tab, setTab] = useState<"activity" | "library">("activity");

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

  const width = useTimelineEmbedWidth();
  const [openVisual, setOpenVisual] = useState<string | null>(null);
  const libraryCount =
    activity.viewedImages.length + activity.sharedVisuals.length + activity.uploads.length;

  return (
    <ScrollPage
      gap={12}
      paddingTop={12}
      paddingBottom={28}
      paddingHorizontal={16}
      background={theme.sheet}
    >
      <View layout={{ flexDirection: "row", gap: 8 }}>
        <Pressable
          onPress={() => setTab("activity")}
          layout={{ paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 }}
          style={{
            background: tab === "activity" ? theme.subtle : "transparent",
            cornerRadius: 999,
            borderColor: theme.border,
          }}
        >
          <Text
            fontSize={13}
            fontWeight="semibold"
            color={tab === "activity" ? theme.foreground : theme.muted}
          >
            {m(msg("Activity"))}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab("library")}
          layout={{ paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1 }}
          style={{
            background: tab === "library" ? theme.subtle : "transparent",
            cornerRadius: 999,
            borderColor: theme.border,
          }}
        >
          <Text
            fontSize={13}
            fontWeight="semibold"
            color={tab === "library" ? theme.foreground : theme.muted}
          >
            {m(msg`Library (${{ count: libraryCount }})`)}
          </Text>
        </Pressable>
      </View>

      {tab === "activity" ? (
        activity.turns.length === 0 ? (
          <View
            layout={{ padding: 16, borderWidth: 1 }}
            style={{
              background: theme.subtle,
              cornerRadius: 14,
              borderColor: theme.border,
            }}
          >
            <Text fontSize={14} color={theme.muted} textAlign="center" numberOfLines={0}>
              {m(msg("Tool calls, file reads, commands, and reasoning will appear here by turn."))}
            </Text>
          </View>
        ) : (
          activity.turns.map((turn) => {
            const duration = turn.durationMs !== null ? formatDuration(turn.durationMs, m) : null;
            const stepsLabel = m(
              msg`${plural(
                { count: turn.stepCount },
                {
                  one: part`${{ count: turn.stepCount }} step`,
                  other: part`${{ count: turn.stepCount }} steps`,
                },
              )}`,
            );
            return (
              <View
                key={turn.key}
                layout={{ padding: 14, gap: 8, borderWidth: 1 }}
                style={{
                  background: theme.subtle,
                  cornerRadius: 14,
                  borderColor: theme.border,
                }}
              >
                <View
                  layout={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
                    {turn.active
                      ? m(msg`Turn ${{ turn: turn.turnNumber }} · Live`)
                      : m(msg`Turn ${{ turn: turn.turnNumber }}`)}
                  </Text>
                  <Text fontSize={12} color={theme.muted}>
                    {duration ? `${stepsLabel} · ${duration}` : stepsLabel}
                  </Text>
                </View>
                {turn.promptPreview ? (
                  <Text fontSize={12} color={theme.muted} numberOfLines={1}>
                    {turn.promptPreview}
                  </Text>
                ) : null}
                <View layout={{ gap: 6, paddingTop: 4 }}>
                  {turn.steps.map((step) => (
                    <View key={step.id} layout={{ gap: 5 }}>
                      <Text
                        fontSize={12}
                        numberOfLines={2}
                        color={
                          step.failed
                            ? theme.danger
                            : step.status === "inProgress"
                              ? theme.foreground
                              : theme.secondary
                        }
                      >
                        {step.label}
                      </Text>
                      {step.projectedItem.item.type === "todo_list" &&
                        step.projectedItem.item.steps.map((task) => (
                          <Text
                            key={task.id}
                            fontSize={14}
                            color={task.status === "running" ? theme.foreground : theme.secondary}
                            numberOfLines={0}
                          >
                            {(task.status === "completed"
                              ? "✓  "
                              : task.status === "running"
                                ? "◉  "
                                : "○  ") + task.text}
                          </Text>
                        ))}
                    </View>
                  ))}
                </View>
              </View>
            );
          })
        )
      ) : (
        <View layout={{ gap: 12 }}>
          <View
            layout={{ padding: 14, gap: 8, borderWidth: 1 }}
            style={{
              background: theme.subtle,
              cornerRadius: 14,
              borderColor: theme.border,
            }}
          >
            <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
              {m(msg("Viewed by agent"))}
            </Text>
            {activity.viewedImages.length === 0 ? (
              <Text fontSize={12} color={theme.muted} numberOfLines={0}>
                {m(msg("Images the agent reads or captures appear here."))}
              </Text>
            ) : (
              <ViewedImages threadRef={threadRef} images={activity.viewedImages} />
            )}
          </View>
          {activity.uploads.length > 0 && (
            <View layout={{ gap: 8 }}>
              <Text fontWeight="semibold" fontSize={14} color={theme.foreground}>
                {m(msg("Attachments"))}
              </Text>
              <UserMessageMedia
                threadRef={threadRef}
                attachments={activity.uploads}
                maxWidth={width}
              />
            </View>
          )}
          {activity.sharedVisuals.length > 0 ? (
            <View
              layout={{ padding: 14, gap: 8, borderWidth: 1 }}
              style={{
                background: theme.subtle,
                cornerRadius: 14,
                borderColor: theme.border,
              }}
            >
              <Text fontSize={13} fontWeight="semibold" color={theme.foreground}>
                {m(msg("Shared visuals"))}
              </Text>
              {activity.sharedVisuals.map((visual) => (
                <View key={visual.id} layout={{ gap: 8 }}>
                  <Pressable
                    onPress={() =>
                      setOpenVisual((current) => (current === visual.id ? null : visual.id))
                    }
                    layout={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}
                  >
                    <Text
                      fontSize={14}
                      layout={{ flex: 1 }}
                      color={theme.foreground}
                      numberOfLines={2}
                    >
                      {visual.title}
                    </Text>
                    <Text fontSize={12} color={theme.secondary}>
                      {m(msg`Turn ${{ turn: visual.turnNumber }}`)}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          {activity.sharedVisuals.map((visual) =>
            openVisual !== visual.id ? null : visual.kind === "html-render" ? (
              <TimelineHtmlRender
                key={visual.id}
                environmentId={threadRef.environmentId}
                threadId={threadRef.threadId}
                render={visual.render}
              />
            ) : (
              <TimelineMcpApp
                key={visual.id}
                environmentId={threadRef.environmentId}
                threadId={visual.sourceThreadId}
                conversationThreadId={threadRef.threadId}
                itemId={visual.itemId}
                revision={visual.revision}
                app={visual.app}
              />
            ),
          )}
        </View>
      )}
    </ScrollPage>
  );
}
