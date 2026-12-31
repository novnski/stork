import { runAtomCommand } from "@novnski/client-runtime/state/runtime";
import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import type { ThreadActivitySummary } from "@novnski/client-runtime/work-log/thread-activity";
import type { TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { formatMessageTimestamp } from "@novnski/shared/messageTimestamp";
import { msg } from "gt-i18n";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { useRefusedAssets } from "../../state/assets.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { threadEnvironment } from "../../state/threads.ts";
import { ActivityIndicator } from "../../ui/ActivityIndicator.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { useTimelineEmbedWidth } from "./embedWidth.ts";
import { TimelineHtmlRender } from "./HtmlRender.tsx";
import { TimelineMcpApp } from "./McpApp.tsx";
import { AttachmentImage } from "./MessageAttachments.tsx";
import { useViewedImages, ViewedImage } from "./ViewedImages.tsx";

const PHOTO_COLUMNS = 3;
const PHOTO_GAP = 2;

function SectionTitle(props: { readonly title: string; readonly count: number }) {
  const theme = useTheme();
  return (
    <View layout={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 }}>
      <Text fontSize={12} fontWeight="semibold" color={theme.muted}>
        {props.title}
      </Text>
      <Text fontSize={12} color={theme.muted}>
        {`${props.count}`}
      </Text>
    </View>
  );
}

interface LibraryPhoto {
  readonly key: string;
  readonly name: string;
  readonly itemId: TurnItemId;
  readonly picture: ReactNode;
}

/** A photo grid, as a messaging app keeps the media of a chat. */
function LibraryPhotos(props: {
  readonly title: string;
  readonly width: number;
  readonly side: number;
  readonly photos: ReadonlyArray<LibraryPhoto>;
  readonly gone: number;
  readonly onShowInChat: (itemId: TurnItemId) => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { side } = props;
  return (
    <View layout={{ gap: 8 }}>
      <SectionTitle title={props.title} count={props.photos.length} />
      <View
        layout={{
          width: props.width,
          flexDirection: "row",
          flexWrap: "wrap",
          gap: PHOTO_GAP,
          overflow: "hidden",
        }}
        style={{ cornerRadius: 16 }}
      >
        {props.photos.map((photo) => (
          <View key={photo.key} layout={{ width: side, height: side }}>
            {photo.picture}
            <Pressable
              onPress={() => props.onShowInChat(photo.itemId)}
              accessibilityTitle={m(msg`Show ${{ name: photo.name }} in chat`)}
              layout={{
                position: "absolute",
                top: 6,
                right: 6,
                width: 28,
                height: 28,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{ background: "rgba(0, 0, 0, 0.55)", cornerRadius: 14 }}
            >
              <Icon name="bubble.left" size={14} color="#ffffff" />
            </Pressable>
          </View>
        ))}
      </View>
      {props.gone > 0 ? (
        <Text fontSize={12} color={theme.muted} layout={{ paddingHorizontal: 4 }}>
          {m(msg`${{ count: props.gone }} no longer available`)}
        </Text>
      ) : null}
    </View>
  );
}

function LibraryHistory(props: {
  readonly threadRef: ScopedThreadRef;
  readonly imageCount: number;
  readonly loading: boolean;
  readonly failed: boolean;
}) {
  const { imageCount, loading, threadRef } = props;
  const { environmentId, threadId } = threadRef;
  const theme = useTheme();
  const m = useMessages();
  const [search, setSearch] = useState({ imageCount, loading, pages: 0 });
  const currentSearch = nextLibrarySearch(search, { imageCount, loading });
  if (currentSearch !== search) setSearch(currentSearch);
  // The first images load by themselves; after that the reader asks for more.
  const waits = props.failed || imageCount > 0 || librarySearchAsks(currentSearch);
  useEffect(() => {
    if (loading || waits) return;
    void runAtomCommand(
      appAtomRegistry,
      threadEnvironment.loadEarlierHistory,
      { environmentId, input: { threadId } },
      { reportFailure: false },
    );
  }, [environmentId, loading, threadId, waits]);
  if (!waits || loading) {
    return (
      <Text fontSize={12} color={theme.muted} textAlign="center" layout={{ paddingVertical: 8 }}>
        {m(msg("Looking for earlier images…"))}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={() => {
        setSearch({ imageCount, loading, pages: 0 });
        void runAtomCommand(appAtomRegistry, threadEnvironment.loadEarlierHistory, {
          environmentId,
          input: { threadId },
        });
      }}
      layout={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}
    >
      <Text fontSize={13} fontWeight="semibold" color={theme.secondary}>
        {m(msg("Look further back"))}
      </Text>
    </Pressable>
  );
}

/** Everything visual in the thread, each with the way back to its place in the chat. */
export function ThreadLibrary(props: {
  readonly activity: Pick<ThreadActivitySummary, "uploads" | "viewedImages" | "sharedVisuals">;
  readonly threadRef: ScopedThreadRef;
  readonly history: {
    readonly hasMoreHistory: boolean;
    readonly loading: boolean;
    readonly error: unknown;
  };
  readonly onShowInChat: (itemId: TurnItemId) => void;
}) {
  const { activity, history, threadRef, onShowInChat } = props;
  const { environmentId, threadId } = threadRef;
  const theme = useTheme();
  const m = useMessages();
  const width = useTimelineEmbedWidth();
  const side = Math.floor((width - PHOTO_GAP * (PHOTO_COLUMNS - 1)) / PHOTO_COLUMNS);
  const tile = { width: side, height: side };
  const [openVisual, setOpenVisual] = useState<string | null>(null);
  const [thumbnails] = useState<ComponentProps<typeof AttachmentImage>["views"]>(() => new Map());
  const { resolved, open } = useViewedImages(threadRef, activity.viewedImages);
  const written = resolved.flatMap((image) =>
    image.asset === null ? [] : [{ path: image.path, resource: image.asset.resource }],
  );
  const refusedIndexes = useRefusedAssets(
    environmentId,
    written.map(({ resource }) => resource),
  );
  const refused = new Set(
    written.flatMap(({ path }, index) => (refusedIndexes.has(index) ? [path] : [])),
  );
  const viewed = resolved.filter(
    (image) => (image.asset !== null || image.pending) && !refused.has(image.path),
  );
  return (
    <View layout={{ gap: 20 }}>
      {activity.sharedVisuals.length > 0 ? (
        <View layout={{ gap: 8 }}>
          <SectionTitle title={m(msg("Shared visuals"))} count={activity.sharedVisuals.length} />
          <View
            layout={{ borderWidth: 1, overflow: "hidden", paddingVertical: 4 }}
            style={{
              background: theme.groupedCard,
              borderColor: theme.borderSubtle,
              cornerRadius: 22,
            }}
          >
            {activity.sharedVisuals.map((visual) => (
              <Pressable
                key={visual.id}
                onPress={() =>
                  setOpenVisual((current) => (current === visual.id ? null : visual.id))
                }
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}
              >
                <View
                  layout={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
                  style={{ background: theme.subtle, cornerRadius: 12 }}
                >
                  <Icon name="square.grid.2x2" size={18} color={theme.primaryText} />
                </View>
                <View layout={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text
                    fontSize={14}
                    fontWeight="semibold"
                    color={theme.foreground}
                    numberOfLines={1}
                  >
                    {visual.title}
                  </Text>
                  <Text fontSize={12} color={theme.muted}>
                    {formatMessageTimestamp(visual.createdAt)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
          {activity.sharedVisuals.map((visual) =>
            openVisual !== visual.id ? null : visual.kind === "html-render" ? (
              <TimelineHtmlRender
                key={visual.id}
                environmentId={environmentId}
                threadId={threadId}
                render={visual.render}
              />
            ) : (
              <TimelineMcpApp
                key={visual.id}
                environmentId={environmentId}
                threadId={visual.sourceThreadId}
                conversationThreadId={threadId}
                itemId={visual.itemId}
                revision={visual.revision}
                app={visual.app}
              />
            ),
          )}
        </View>
      ) : null}
      {activity.uploads.length > 0 ? (
        <LibraryPhotos
          title={m(msg("Attachments"))}
          width={width}
          side={side}
          gone={0}
          onShowInChat={onShowInChat}
          photos={activity.uploads.map((image) => ({
            key: image.id,
            name: image.name,
            itemId: image.itemId,
            picture: (
              <AttachmentImage
                threadRef={threadRef}
                attachment={image}
                gallery={activity.uploads}
                views={thumbnails}
                size={tile}
                resizeMode="cover"
                cornerRadius={0}
                background={theme.subtle}
              />
            ),
          }))}
        />
      ) : null}
      {activity.viewedImages.length > 0 ? (
        <LibraryPhotos
          title={m(msg("Viewed by agent"))}
          width={width}
          side={side}
          gone={refused.size}
          onShowInChat={onShowInChat}
          photos={viewed.map(({ id, path, label, itemId, asset, dimensions }) => ({
            key: id,
            name: label,
            itemId,
            picture:
              asset === null ? (
                <View
                  layout={{ ...tile, alignItems: "center", justifyContent: "center" }}
                  style={{ background: theme.codeBackground }}
                >
                  <ActivityIndicator />
                </View>
              ) : (
                <Pressable onPress={() => open(path, asset, viewed)}>
                  <ViewedImage
                    environmentId={environmentId}
                    asset={asset}
                    width={side}
                    storedSize={dimensions}
                    tile={tile}
                  />
                </Pressable>
              ),
          }))}
        />
      ) : null}
      {history.hasMoreHistory ? (
        <LibraryHistory
          threadRef={threadRef}
          imageCount={activity.viewedImages.length + activity.uploads.length}
          loading={history.loading}
          failed={history.error !== null}
        />
      ) : null}
    </View>
  );
}
