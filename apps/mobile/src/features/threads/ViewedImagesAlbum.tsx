import {
  ALBUM_CANDIDATE_COUNT,
  ALBUM_TILE_COUNT,
  albumLayout,
} from "@novnski/client-runtime/work-log/image-album";
import {
  resolveViewedImageAsset,
  type ViewedImage,
} from "@novnski/client-runtime/work-log/presentation";
import type { EnvironmentId, ThreadId } from "@novnski/contracts/baseSchemas";
import { part, plural, useGT } from "gt-react-native";
import { use } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { useRefusedAssets } from "../../state/assets";
import { ThreadMarkdownImageView } from "./ThreadMarkdownImage";
import type { ViewedImageRenderer } from "./thread-work-log";
import { WorkspaceMutationIdContext } from "./workspaceMutationIdContext";

const GRID_GAP = 8;
const TILE_GAP = 2;
const ALBUM_MAX_WIDTH = 480;
const SINGLE_IMAGE_WIDTH = 320;
/** The same inset as the message bubbles above and below. */
const ROW_INSET = 4;

type Size = { readonly width: number; readonly height: number };

function AlbumPicture(props: {
  readonly image: ViewedImage;
  readonly width: number;
  readonly tile?: Size;
  readonly renderImage: ViewedImageRenderer;
}) {
  const { path, pending, dimensions } = props.image;
  // The running Read may not have written the file yet, so hold its frame unrequested.
  return pending ? (
    <ThreadMarkdownImageView
      uri={null}
      sourceKey={path}
      unavailable={false}
      alt={null}
      tile={props.tile}
      onPressPreview={() => undefined}
    />
  ) : (
    props.renderImage(path, dimensions, props.width, props.tile)
  );
}

/** Every image in two columns, each in its own shape. */
export function ViewedImageGrid(props: {
  readonly images: ReadonlyArray<ViewedImage>;
  readonly width: number;
  readonly renderImage: ViewedImageRenderer;
}) {
  const width = Math.floor((props.width - GRID_GAP) / 2);
  return (
    <View className="flex-row flex-wrap pb-2" style={{ gap: GRID_GAP }}>
      {props.images.map((image) => (
        <View key={image.path} style={{ width }}>
          <AlbumPicture image={image} width={width} renderImage={props.renderImage} />
        </View>
      ))}
    </View>
  );
}

/** Images the agent opened one after the other, as one picture that opens into all of them. */
export function ViewedImagesAlbum(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly workspaceRoot: string | null | undefined;
  readonly images: ReadonlyArray<ViewedImage>;
  readonly contentWidth: number;
  readonly expanded: boolean;
  readonly revealedItemId: string | null;
  readonly renderImage: ViewedImageRenderer;
  readonly onToggle: () => void;
}) {
  const { revealedItemId } = props;
  const gt = useGT();
  const images = props.images.flatMap((image) => {
    const asset = resolveViewedImageAsset(image.path, {
      threadId: props.threadId,
      workspaceRoot: props.workspaceRoot,
    });
    return asset ? [{ ...image, resource: asset.resource }] : [];
  });
  const holdsRevealed =
    revealedItemId !== null && images.some((image) => image.itemId === revealedItemId);
  const asked = props.expanded || holdsRevealed ? images : images.slice(0, ALBUM_CANDIDATE_COUNT);
  const written = asked.filter((image) => !image.pending);
  const refusedIndices = useRefusedAssets(
    props.environmentId,
    written.map(({ resource }) => resource),
    use(WorkspaceMutationIdContext),
  );
  const refused = new Set(
    written.flatMap(({ path }, index) => (refusedIndices.has(index) ? [path] : [])),
  );
  const available = asked.filter(({ path }) => !refused.has(path));
  const tiles = available.slice(0, ALBUM_TILE_COUNT);
  const more = images.length - refused.size - tiles.length;
  // An image picked in the library has to be on screen.
  const expanded =
    props.expanded || (holdsRevealed && !tiles.some((image) => image.itemId === revealedItemId));
  const layout = expanded ? null : albumLayout(tiles.length);
  const contentWidth = props.contentWidth - ROW_INSET * 2;
  const width = Math.min(contentWidth, ALBUM_MAX_WIDTH);
  const singleWidth = Math.min(contentWidth, SINGLE_IMAGE_WIDTH);
  const [first] = images;
  const [only] = tiles;
  return (
    <View className="mb-1" style={{ paddingHorizontal: ROW_INSET }}>
      {layout ? (
        <View
          className="overflow-hidden rounded-2xl"
          style={{ width, height: width / layout.aspectRatio }}
        >
          {layout.tiles.map((tile, index) => {
            const image = tiles[index]!;
            // Tiles share the album's edges, so only the sides that meet another one give way.
            const size = {
              width: tile.width * width - (tile.x + tile.width < 1 ? TILE_GAP : 0),
              height:
                (tile.height * width) / layout.aspectRatio -
                (tile.y + tile.height < 1 ? TILE_GAP : 0),
            };
            return (
              <View
                key={image.path}
                className="absolute"
                style={{
                  ...size,
                  left: tile.x * width,
                  top: (tile.y * width) / layout.aspectRatio,
                }}
              >
                <AlbumPicture
                  image={image}
                  width={size.width}
                  tile={size}
                  renderImage={props.renderImage}
                />
                {more > 0 && index === layout.tiles.length - 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={gt`Show ${{ count: more }} more`}
                    onPress={props.onToggle}
                    className="absolute inset-0 items-center justify-center bg-black/55 active:bg-black/45"
                  >
                    <Text className="font-acvila-semibold text-xl tabular-nums text-white">
                      +{more}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : expanded ? (
        <ViewedImageGrid images={available} width={contentWidth} renderImage={props.renderImage} />
      ) : only ? (
        <View style={{ width: singleWidth }}>
          <AlbumPicture image={only} width={singleWidth} renderImage={props.renderImage} />
        </View>
      ) : null}
      {first ? (
        <View className="min-h-8 flex-row items-center gap-3 px-1">
          <Text className="min-w-0 shrink text-xs text-foreground-muted" numberOfLines={1}>
            {images.length === 1
              ? gt`Viewed ${{ name: first.path.split(/[\\/]/).at(-1) ?? first.path }}`
              : gt`${plural(
                  { count: images.length },
                  {
                    one: part`Viewed ${{ count: images.length }} image`,
                    other: part`Viewed ${{ count: images.length }} images`,
                  },
                )}`}
            {refused.size === 0
              ? null
              : ` · ${
                  images.length === 1
                    ? gt`no longer available`
                    : gt`${{ count: refused.size }} no longer available`
                }`}
          </Text>
          {props.expanded || (layout === null && !expanded && more > 0) ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={props.onToggle}
              className="min-h-8 justify-center active:opacity-70"
            >
              <Text className="font-acvila-semibold text-xs text-foreground-muted">
                {props.expanded ? gt`Show less` : gt`Show ${{ count: more }} more`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
