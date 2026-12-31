import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import type { ThreadActivitySummary } from "@novnski/client-runtime/work-log/thread-activity";
import type { EnvironmentId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { T, useGT } from "gt-react-native";
import { type ComponentProps, useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { EmptyState } from "../../components/ui/EmptyState";
import { FilePreviewGallery } from "../../components/ui/FilePreviewGallery";
import type { FilePreviewSource } from "../../components/ui/FilePreviewModal";
import { useRefusedAssets } from "../../state/assets";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { ThreadHtmlRender } from "./HtmlRenderWebView";
import { ThreadMcpApp } from "./McpAppWebView";
import { ThreadMarkdownImage, ThreadMarkdownImageView } from "./ThreadMarkdownImage";
import { useMessageTimeFormatter } from "./useMessageTimeFormatter";

const PHOTO_COLUMNS = 3;
const PHOTO_GAP = 2;

interface LibraryPhoto {
  readonly key: string;
  readonly itemId: TurnItemId;
  readonly name: string;
  readonly alt: string;
  readonly resource: ComponentProps<typeof ThreadMarkdownImage>["resource"];
  readonly srcFragment?: string;
  readonly size?: ComponentProps<typeof ThreadMarkdownImage>["storedSize"];
  readonly pending?: boolean;
}

function SectionTitle(props: { readonly title: string; readonly count: number }) {
  return (
    <View className="flex-row items-center justify-between px-1">
      <Text className="font-acvila-medium text-xs text-foreground-muted">{props.title}</Text>
      <Text className="text-xs text-foreground-muted">{props.count}</Text>
    </View>
  );
}

/** A photo grid, as a messaging app keeps the media of a chat. */
function LibraryPhotos(props: {
  readonly title: string;
  readonly environmentId: EnvironmentId;
  readonly width: number;
  readonly photos: ReadonlyArray<LibraryPhoto>;
  readonly onPreview: (source: FilePreviewSource) => void;
  readonly onShowInChat: (itemId: TurnItemId) => void;
}) {
  const gt = useGT();
  const { environmentId } = props;
  const refused = useRefusedAssets(
    environmentId,
    props.photos.map((photo) => photo.resource),
  );
  const available = props.photos.filter((photo, index) => photo.pending || !refused.has(index));
  const gone = props.photos.length - available.length;
  const side = Math.floor((props.width - PHOTO_GAP * (PHOTO_COLUMNS - 1)) / PHOTO_COLUMNS);
  const tile = { width: side, height: side };
  return (
    <View className="gap-2">
      <SectionTitle title={props.title} count={available.length} />
      <FilePreviewGallery
        value={available.flatMap((photo) =>
          photo.pending
            ? []
            : [
                {
                  kind: "image" as const,
                  environmentId,
                  resource: photo.resource,
                  name: photo.name,
                  ...(photo.srcFragment ? { srcFragment: photo.srcFragment } : {}),
                },
              ],
        )}
      >
        <View className="flex-row flex-wrap overflow-hidden rounded-2xl" style={{ gap: PHOTO_GAP }}>
          {available.map((photo) => (
            <View key={photo.key} style={tile}>
              {photo.pending ? (
                <ThreadMarkdownImageView
                  uri={null}
                  sourceKey={photo.key}
                  unavailable={false}
                  alt={null}
                  tile={tile}
                  onPressPreview={() => undefined}
                />
              ) : (
                <ThreadMarkdownImage
                  environmentId={environmentId}
                  resource={photo.resource}
                  alt={photo.alt}
                  {...(photo.srcFragment ? { srcFragment: photo.srcFragment } : {})}
                  storedSize={photo.size}
                  tile={tile}
                  onPressPreview={props.onPreview}
                />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={gt`Show ${{ name: photo.name }} in chat`}
                hitSlop={8}
                onPress={() => props.onShowInChat(photo.itemId)}
                className="absolute right-1.5 top-1.5 size-7 items-center justify-center rounded-full bg-black/55 active:bg-black/75"
              >
                <SymbolView
                  name={{ ios: "bubble.left", android: "chat_bubble" }}
                  size={14}
                  type="monochrome"
                  tintColor="#ffffff"
                />
              </Pressable>
            </View>
          ))}
        </View>
      </FilePreviewGallery>
      {gone > 0 ? (
        <Text className="px-1 text-xs text-foreground-muted">
          {gt`${{ count: gone }} no longer available`}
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
  const loadEarlierHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    reportFailure: false,
  });
  const [search, setSearch] = useState({ imageCount, loading, pages: 0 });
  const currentSearch = nextLibrarySearch(search, { imageCount, loading });
  if (currentSearch !== search) setSearch(currentSearch);
  // The first images load by themselves; after that the reader asks for more.
  const waits = props.failed || imageCount > 0 || librarySearchAsks(currentSearch);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- pages earlier history from the server until the library has something to show
  useEffect(() => {
    if (loading || waits) return;
    void loadEarlierHistory({ environmentId, input: { threadId } });
  }, [environmentId, loadEarlierHistory, loading, threadId, waits]);
  return waits && !loading ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setSearch({ imageCount, loading, pages: 0 });
        void loadEarlierHistory({ environmentId, input: { threadId } });
      }}
      className="min-h-11 items-center justify-center rounded-lg active:bg-subtle"
    >
      <Text className="font-acvila-medium text-xs text-foreground-secondary">
        <T>Look further back</T>
      </Text>
    </Pressable>
  ) : (
    <Text className="py-2 text-center text-xs text-foreground-muted">
      <T>Looking for earlier images…</T>
    </Text>
  );
}

/** Everything visual in the thread, each with the way back to its place in the chat. */
export function ThreadLibrary(props: {
  readonly activity: Pick<ThreadActivitySummary, "uploads" | "viewedImages" | "sharedVisuals">;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | null | undefined;
  readonly history: {
    readonly hasMoreHistory: boolean;
    readonly loading: boolean;
    readonly error: unknown;
  };
  readonly onPreview: (source: FilePreviewSource) => void;
  readonly onShowInChat: (itemId: TurnItemId) => void;
}) {
  const { activity, history, threadRef, workspaceRoot } = props;
  const { environmentId, threadId } = threadRef;
  const gt = useGT();
  const formatTime = useMessageTimeFormatter();
  const iconColor = useAppearancePreferences().themeVariables["--color-icon-subtle"];
  const [width, setWidth] = useState(0);
  const [opened, setOpened] = useState<string | null>(null);
  const empty =
    activity.uploads.length === 0 &&
    activity.viewedImages.length === 0 &&
    activity.sharedVisuals.length === 0;
  const photos = {
    environmentId,
    width,
    onPreview: props.onPreview,
    onShowInChat: props.onShowInChat,
  };
  if (empty && !history.hasMoreHistory) {
    return (
      <EmptyState
        variant="plain"
        icon="photo"
        title={gt`No images yet`}
        detail={gt`Pictures you send and everything the agent looks at collect here.`}
      />
    );
  }
  return (
    <View
      className="gap-5"
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
    >
      {activity.sharedVisuals.length > 0 ? (
        <View className="gap-2">
          <SectionTitle title={gt`Shared visuals`} count={activity.sharedVisuals.length} />
          <View className="overflow-hidden rounded-3xl border border-border-subtle bg-grouped-card py-1">
            {activity.sharedVisuals.map((visual) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: opened === visual.id }}
                onPress={() => setOpened((current) => (current === visual.id ? null : visual.id))}
                key={visual.id}
                className="flex-row items-center gap-3 px-3 py-2 active:bg-subtle"
              >
                <View className="size-10 items-center justify-center rounded-xl bg-subtle">
                  <SymbolView
                    name="square.grid.2x2"
                    size={18}
                    type="monochrome"
                    tintColorClassName="accent-primary-text"
                  />
                </View>
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="font-acvila-medium text-sm text-foreground">
                    {visual.title}
                  </Text>
                  <Text className="text-xs text-foreground-muted">
                    {formatTime(visual.createdAt)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
          {width > 0 &&
            activity.sharedVisuals.map((visual) =>
              opened !== visual.id ? null : visual.kind === "html-render" ? (
                <ThreadHtmlRender
                  key={visual.id}
                  environmentId={environmentId}
                  threadId={threadId}
                  render={visual.render}
                  frameWidth={width}
                  iconColor={iconColor}
                />
              ) : (
                <ThreadMcpApp
                  key={visual.id}
                  environmentId={environmentId}
                  threadId={visual.sourceThreadId}
                  conversationThreadId={threadId}
                  itemId={visual.itemId}
                  revision={visual.revision}
                  app={visual.app}
                  width={width}
                />
              ),
            )}
        </View>
      ) : null}
      {activity.uploads.length > 0 && width > 0 ? (
        <LibraryPhotos
          {...photos}
          title={gt`Attachments`}
          photos={activity.uploads.map((image) => ({
            key: image.id,
            itemId: image.itemId,
            name: image.name,
            alt: image.name,
            resource: {
              _tag: "attachment",
              attachmentId: image.id,
              fileName: image.name,
              mimeType: image.mimeType,
              disposition: "inline",
            },
          }))}
        />
      ) : null}
      {activity.viewedImages.length > 0 && width > 0 ? (
        <LibraryPhotos
          {...photos}
          title={gt`Viewed by agent`}
          photos={activity.viewedImages.flatMap((image) => {
            const asset = resolveViewedImageAsset(image.path, { threadId, workspaceRoot });
            return asset
              ? [
                  {
                    key: image.id,
                    itemId: image.itemId,
                    name: image.label,
                    size: image.dimensions,
                    pending: image.pending,
                    ...asset,
                  },
                ]
              : [];
          })}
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
