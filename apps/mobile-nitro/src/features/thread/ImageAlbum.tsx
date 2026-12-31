import {
  ALBUM_CANDIDATE_COUNT,
  ALBUM_TILE_COUNT,
  albumLayout,
} from "@novnski/client-runtime/work-log/image-album";
import type { ViewedImage as ViewedImageEntry } from "@novnski/client-runtime/work-log/presentation";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { fileBasename } from "@novnski/shared/path";
import { msg, part, plural } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { useRefusedAssets } from "../../state/assets.ts";
import { ActivityIndicator } from "../../ui/ActivityIndicator.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { useTheme } from "../../ui/theme.ts";
import { TIMELINE_GUTTER, useTimelineEmbedWidth } from "./embedWidth.ts";
import { useViewedImages, ViewedImage, ViewedImages } from "./ViewedImages.tsx";

const MAX_WIDTH = 480;
const GAP = 1;
const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const CENTERED = { alignItems: "center", justifyContent: "center" } as const;
const CAPTION = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  minHeight: 28,
  paddingLeft: TIMELINE_GUTTER + 6,
  paddingRight: TIMELINE_GUTTER,
} as const;

/** Images the agent opened one after the other, as one picture that opens into all of them. */
export function ImageAlbum(props: {
  readonly threadRef: ScopedThreadRef;
  readonly images: ReadonlyArray<ViewedImageEntry>;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const theme = useTheme();
  const m = useMessages();
  const { expanded, onToggle } = props;
  const { environmentId } = props.threadRef;
  const width = Math.min(useTimelineEmbedWidth(), MAX_WIDTH);
  const { resolved, open } = useViewedImages(props.threadRef, props.images);
  const images = resolved.filter(({ asset, pending }) => asset !== null || pending);
  const asked = expanded ? images : images.slice(0, ALBUM_CANDIDATE_COUNT);
  const ready = asked.flatMap(({ path, asset }) => (asset === null ? [] : [{ path, asset }]));
  const refusedIndexes = useRefusedAssets(
    environmentId,
    ready.map(({ asset }) => asset.resource),
  );
  const refused = new Set(
    ready.flatMap(({ path }, index) => (refusedIndexes.has(index) ? [path] : [])),
  );
  const available = asked.filter(({ path }) => !refused.has(path));
  const tiles = available.slice(0, ALBUM_TILE_COUNT);
  const more = images.length - refused.size - tiles.length;
  const layout = expanded ? null : albumLayout(tiles.length);
  const height = layout === null ? 0 : Math.round(width / layout.aspectRatio);
  const [only] = tiles;
  const [first] = images;
  if (first === undefined) return null;
  return (
    <View layout={{ paddingBottom: 4 }}>
      {expanded ? (
        <ViewedImages threadRef={props.threadRef} images={available} />
      ) : layout ? (
        <View
          layout={{ width, height, marginLeft: TIMELINE_GUTTER, overflow: "hidden" }}
          style={{ cornerRadius: 16 }}
        >
          {layout.tiles.map((tile, index) => {
            const { path, asset, dimensions } = tiles[index]!;
            const size = {
              width: tile.width * width - 2 * GAP,
              height: tile.height * height - 2 * GAP,
            };
            const opensRest = more > 0 && index === layout.tiles.length - 1;
            return (
              <View
                key={path}
                layout={{
                  position: "absolute",
                  left: tile.x * width + GAP,
                  top: tile.y * height + GAP,
                  ...size,
                }}
              >
                {asset === null ? (
                  <View
                    layout={{ ...size, ...CENTERED }}
                    style={{ background: theme.codeBackground }}
                  >
                    <ActivityIndicator />
                  </View>
                ) : (
                  <Pressable onPress={() => open(path, asset, available)}>
                    <ViewedImage
                      environmentId={environmentId}
                      asset={asset}
                      width={width}
                      storedSize={dimensions}
                      tile={size}
                    />
                  </Pressable>
                )}
                {opensRest ? (
                  <Pressable
                    onPress={onToggle}
                    accessibilityTitle={m(msg`Show ${{ count: more }} more`)}
                    layout={{ ...FILL, ...CENTERED }}
                    style={{ background: "rgba(0, 0, 0, 0.55)" }}
                  >
                    <Text fontSize={20} fontWeight="semibold" color="#ffffff">
                      {`+${more}`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : only?.asset ? (
        <View layout={{ paddingLeft: TIMELINE_GUTTER }}>
          <Pressable
            onPress={() => open(only.path, only.asset!, available)}
            layout={{ alignSelf: "flex-start" }}
          >
            <ViewedImage
              environmentId={environmentId}
              asset={only.asset}
              width={width}
              storedSize={only.dimensions}
            />
          </Pressable>
        </View>
      ) : null}
      <View layout={CAPTION}>
        <Text fontSize={12} color={theme.muted} numberOfLines={1} layout={{ flexShrink: 1 }}>
          {[
            images.length === 1
              ? m(msg`Viewed ${{ name: fileBasename(first.path) }}`)
              : m(
                  msg`${plural({ count: images.length }, { one: part`Viewed ${{ count: images.length }} image`, other: part`Viewed ${{ count: images.length }} images` })}`,
                ),
            ...(refused.size === 0
              ? []
              : [
                  images.length === 1
                    ? m(msg("no longer available"))
                    : m(msg`${{ count: refused.size }} no longer available`),
                ]),
          ].join(" · ")}
        </Text>
        {expanded || (layout === null && more > 0) ? (
          <Pressable onPress={onToggle} layout={{ minHeight: 28, justifyContent: "center" }}>
            <Text fontSize={12} fontWeight="semibold" color={theme.primaryText}>
              {expanded ? m(msg("Show less")) : m(msg`Show ${{ count: more }} more`)}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
