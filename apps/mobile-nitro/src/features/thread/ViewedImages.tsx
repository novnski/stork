import { useAtomValue } from "@effect/atom-react";
import {
  resolveViewedImageAsset,
  type ViewedImage as ViewedImageEntry,
} from "@novnski/client-runtime/work-log/presentation";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { fileBasename } from "@novnski/shared/path";
import { msg } from "gt-i18n";
import { type StackNavigationProp, useNavigation } from "nitro-ui-navigation";
import type { ReactNode } from "react";
import { Image, Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import type { DetailRoutes } from "../../routes.ts";
import { useAssetUrlState } from "../../state/assets.ts";
import { environmentThreadDetails, projectAtomOrNone } from "../../state/threads.ts";
import { ActivityIndicator } from "../../ui/ActivityIndicator.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useAssetImageLoader } from "../../ui/assetImages.ts";
import { svgImageLoaderFor } from "../../ui/RemoteImage.tsx";
import { useTheme } from "../../ui/theme.ts";
import type { ImageGalleryItem } from "../files/FilePreviews.tsx";
import { TIMELINE_GUTTER, useTimelineEmbedWidth } from "./embedWidth.ts";
import { openImagePreview } from "../files/openImagePreview.ts";

const GAP = 8;
const MAX_SIDE = 480;
// Enough for a half-width thumbnail at 3x.
const SVG_THUMBNAIL_PIXEL_SIZE = 720;
const MAX_CACHED_DIMENSIONS = 300;

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

// Cached pixel sizes across scroll recycles so images draw at their final aspect ratio immediately.
const imageDimensionsCache = new Map<string, ImageDimensions>();

export function cachedImageDimensions(key: string): ImageDimensions | undefined {
  return imageDimensionsCache.get(key);
}

export function rememberImageDimensions(
  key: string,
  dimensions: ImageDimensions | undefined,
): void {
  if (dimensions === undefined || dimensions.width <= 0 || dimensions.height <= 0) return;
  const existing = imageDimensionsCache.get(key);
  if (
    existing !== undefined &&
    existing.width === dimensions.width &&
    existing.height === dimensions.height
  ) {
    return;
  }
  if (imageDimensionsCache.size >= MAX_CACHED_DIMENSIONS) {
    imageDimensionsCache.delete(imageDimensionsCache.keys().next().value!);
  }
  imageDimensionsCache.set(key, dimensions);
}

/** apps/mobile's resolveMarkdownImageDisplaySize, else its 16:9 placeholder. */
export function displaySize(width: number, source: ImageDimensions | undefined) {
  const maxWidth = Math.min(width, MAX_SIDE);
  if (source === undefined || source.width <= 0 || source.height <= 0) {
    return { width: maxWidth, height: Math.round((maxWidth * 9) / 16) };
  }
  const scale = Math.min(
    1,
    width / source.width,
    MAX_SIDE / source.width,
    MAX_SIDE / source.height,
  );
  return { width: Math.round(source.width * scale), height: Math.round(source.height * scale) };
}

/** Fills `tile` with the image from its top edge, or with all of it while its size is unknown. */
function coverFrame(tile: ImageDimensions, source: ImageDimensions | undefined) {
  const known = source !== undefined && source.width > 0 && source.height > 0 ? source : tile;
  const scale = Math.max(tile.width / known.width, tile.height / known.height);
  const width = known.width * scale;
  const left = (tile.width - width) / 2;
  return { position: "absolute" as const, top: 0, left, width, height: known.height * scale };
}

type ViewedImageAsset = NonNullable<ReturnType<typeof resolveViewedImageAsset>>;

export function ViewedImage(props: {
  readonly environmentId: EnvironmentId;
  readonly asset: ViewedImageAsset;
  readonly width: number;
  readonly storedSize?: ImageDimensions | undefined;
  /** Crops the image to this size instead of keeping its shape within `width`. */
  readonly tile?: ImageDimensions;
}) {
  const theme = useTheme();
  const m = useMessages();
  const state = useAssetUrlState(props.environmentId, props.asset.resource);
  const svg = /\.svg$/i.test(props.asset.resource.path);
  const bitmap = useAssetImageLoader(props.environmentId, props.asset.resource, svg ? null : state);
  const cacheKey = `${props.environmentId}:${props.asset.resource.path}`;
  if (state._tag === "Success" && state.imageDimensions !== undefined) {
    rememberImageDimensions(cacheKey, state.imageDimensions);
  }
  const source =
    (state._tag === "Success" ? state.imageDimensions : undefined) ??
    cachedImageDimensions(cacheKey) ??
    props.storedSize;
  const { tile } = props;
  const size = tile ?? displaySize(props.width, source);
  const frame = {
    layout: size,
    style: { background: theme.codeBackground, cornerRadius: tile ? 0 : 10 },
  };
  if (state._tag !== "Success") {
    return (
      <View {...frame} layout={{ ...size, alignItems: "center", justifyContent: "center" }}>
        {state._tag === "Failure" ? (
          <Text fontSize={12} color={theme.muted} textAlign="center" layout={{ padding: 12 }}>
            {m(msg("Image unavailable"))}
          </Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }
  const image =
    bitmap ?? svgImageLoaderFor(state.url + props.asset.srcFragment, SVG_THUMBNAIL_PIXEL_SIZE);
  return tile ? (
    <View layout={{ ...tile, overflow: "hidden" }} style={frame.style}>
      <Image image={image} resizeMode="cover" layout={coverFrame(tile, source)} />
    </View>
  ) : (
    <Image image={image} resizeMode="contain" layout={size} style={frame.style} />
  );
}

/** Where the images a tool read live, and how to open one with the others beside it. */
export function useViewedImages<Entry extends ViewedImageEntry>(
  threadRef: ScopedThreadRef,
  images: ReadonlyArray<Entry>,
) {
  const navigation = useNavigation<StackNavigationProp<DetailRoutes>>();
  const { environmentId, threadId } = threadRef;
  const thread = useAtomValue(environmentThreadDetails.threadAtom(threadRef));
  const worktreePath = useAtomValue(environmentThreadDetails.worktreePathAtom(threadRef));
  const project = useAtomValue(
    projectAtomOrNone(environmentId, thread?.projection.thread.projectId),
  );
  const workspaceRoot = worktreePath ?? project?.workspaceRoot ?? null;
  const resolved = images.map((entry) => ({
    ...entry,
    asset: entry.pending ? null : resolveViewedImageAsset(entry.path, { threadId, workspaceRoot }),
  }));
  const open = (
    path: string,
    asset: ViewedImageAsset,
    beside: ReadonlyArray<{ readonly path: string; readonly asset: ViewedImageAsset | null }>,
  ) => {
    if (/\.svg$/i.test(path)) {
      navigation.push("ThreadFile", { environmentId, threadId, path });
      return;
    }
    const pictures = beside.flatMap((entry) =>
      entry.asset !== null && !/\.svg$/i.test(entry.path) ? [entry] : [],
    );
    const initialIndex = pictures.findIndex((entry) => entry.path === path);
    if (pictures.length > 1 && initialIndex >= 0) {
      openImagePreview(navigation, {
        environmentId,
        title: fileBasename(path),
        items: pictures.map((entry): ImageGalleryItem => ({
          title: fileBasename(entry.path),
          resource: entry.asset!.resource,
        })),
        initialIndex,
      });
    } else {
      openImagePreview(navigation, {
        environmentId,
        title: fileBasename(path),
        resource: asset.resource,
      });
    }
  };
  return { resolved, open };
}

/** apps/mobile's viewed-images row: images a tool read, two to a row. */
export function ViewedImages<Entry extends ViewedImageEntry>(props: {
  readonly threadRef: ScopedThreadRef;
  readonly images: ReadonlyArray<Entry>;
  /** Under each image, for a library where it stands apart from its message. */
  readonly renderCaption?: (image: Entry) => ReactNode;
}) {
  const theme = useTheme();
  const { environmentId } = props.threadRef;
  const width = Math.floor((useTimelineEmbedWidth() - GAP) / 2);
  const { resolved, open } = useViewedImages(props.threadRef, props.images);
  return (
    <View
      layout={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: GAP,
        paddingLeft: TIMELINE_GUTTER,
        paddingRight: TIMELINE_GUTTER,
        paddingBottom: 8,
      }}
    >
      {resolved.map((image) => {
        const { path, pending, asset, dimensions } = image;
        return (
          <View key={path} layout={{ width }}>
            {asset !== null ? (
              <Pressable onPress={() => open(path, asset, resolved)}>
                <ViewedImage
                  environmentId={environmentId}
                  asset={asset}
                  width={width}
                  storedSize={dimensions}
                />
              </Pressable>
            ) : pending ? (
              <View
                layout={{
                  ...displaySize(width, undefined),
                  alignItems: "center",
                  justifyContent: "center",
                }}
                style={{ background: theme.codeBackground, cornerRadius: 10 }}
              >
                <ActivityIndicator />
              </View>
            ) : null}
            {props.renderCaption?.(image)}
          </View>
        );
      })}
    </View>
  );
}
