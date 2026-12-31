import { useSyncLayout } from "@legendapp/list/react";
import type { AssetResource } from "@novnski/contracts/assets";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import {
  ALBUM_CANDIDATE_COUNT,
  ALBUM_TILE_COUNT,
  albumLayout,
} from "@novnski/client-runtime/work-log/image-album";
import {
  resolveViewedImageAsset,
  type ViewedImage,
} from "@novnski/client-runtime/work-log/presentation";
import { part, plural, useGT } from "gt-react";
import { use, useState, type CSSProperties } from "react";

import { cn } from "~/lib/utils";
import { useRefusedAssets } from "../../assets/assetUrls";
import { InlineButton } from "../ui/button";
import { ChatMarkdownAssetImage } from "./ChatMarkdownMedia";
import { REVEALED_IMAGE_ID } from "./timelineRevealStore";
import { TimelineRowCtx, type TimelineRow } from "./timelineRowContext";

const REVEALED_IMAGE_PROPS = { id: REVEALED_IMAGE_ID };
const TILE_STYLE: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

type AlbumImage = ViewedImage & {
  readonly asset: NonNullable<ReturnType<typeof resolveViewedImageAsset>>;
};

function AlbumPicture(props: {
  readonly image: AlbumImage;
  readonly environmentId: EnvironmentId;
  readonly style?: CSSProperties | undefined;
  readonly maxHeightRem?: number | undefined;
  readonly className?: string | undefined;
}) {
  const { workspaceRoot, onImageExpand, chatMode, revealedItemId } = use(TimelineRowCtx);
  const { asset, dimensions, itemId, pending } = props.image;
  const revealed = itemId !== undefined && itemId === revealedItemId;
  return (
    <ChatMarkdownAssetImage
      environmentId={props.environmentId}
      resource={asset.resource}
      pending={pending}
      alt={asset.alt}
      srcFragment={asset.srcFragment}
      knownSize={dimensions}
      workspaceRoot={workspaceRoot}
      maxHeightRem={props.maxHeightRem}
      style={props.style}
      framed={props.style === undefined}
      unavailableAs={chatMode ? "nothing" : "frame"}
      className={cn(props.className, revealed && "outline-2 -outline-offset-2 outline-ring")}
      imageProps={revealed ? REVEALED_IMAGE_PROPS : undefined}
      onImageExpand={onImageExpand}
    />
  );
}

export function ViewedImagesTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "viewed-images" }>;
}) {
  const { threadRef, workspaceRoot, chatMode } = use(TimelineRowCtx);
  if (!threadRef) return null;
  const images = row.images.flatMap((image) => {
    const asset = resolveViewedImageAsset(image.path, {
      threadId: threadRef.threadId,
      workspaceRoot,
    });
    return asset ? [{ ...image, asset }] : [];
  });
  if (chatMode) return <ImageAlbum rowId={row.id} images={images} threadRef={threadRef} />;
  return (
    <div className="flex flex-wrap items-start gap-2 px-0.5" data-image-gallery>
      {images.map((image) => (
        <AlbumPicture
          key={image.path}
          image={image}
          environmentId={threadRef.environmentId}
          maxHeightRem={10}
        />
      ))}
    </div>
  );
}

/** Images the agent opened one after the other, as one picture that opens into all of them. */
function ImageAlbum(props: {
  readonly rowId: string;
  readonly images: ReadonlyArray<AlbumImage>;
  readonly threadRef: ScopedThreadRef;
}) {
  const { rowId, images } = props;
  const { environmentId } = props.threadRef;
  const { revealedItemId, workGroupViewState } = use(TimelineRowCtx);
  const gt = useGT();
  const syncLayout = useSyncLayout();
  const { expandedEntries } = workGroupViewState;
  const [expandedByUser, setExpandedByUser] = useState(() => expandedEntries.has(rowId));
  const asked = expandedByUser ? images : images.slice(0, ALBUM_CANDIDATE_COUNT);
  const refused = useRefusedAssets(
    environmentId,
    asked.map(({ asset }): AssetResource => asset.resource),
  );
  const available = asked.filter((_, index) => !refused.has(index));
  const tiles = available.slice(0, ALBUM_TILE_COUNT);
  const more = images.length - refused.size - tiles.length;
  // An image picked in the library has to be on screen.
  const hidesRevealed =
    revealedItemId != null &&
    images.some((image) => image.itemId === revealedItemId) &&
    !tiles.some((image) => image.itemId === revealedItemId);
  const expanded = expandedByUser || hidesRevealed;
  const setExpanded = (next: boolean) => {
    if (next) expandedEntries.add(rowId);
    else expandedEntries.delete(rowId);
    setExpandedByUser(next);
    syncLayout();
  };
  const layout = expanded ? null : albumLayout(tiles.length);
  const [first] = images;
  return (
    <div className="max-w-[min(100%,35rem)]">
      {layout ? (
        <div
          data-image-gallery
          data-image-album=""
          className="relative w-[30rem] max-w-full overflow-hidden rounded-2xl"
          style={{ aspectRatio: layout.aspectRatio }}
        >
          {layout.tiles.map((tile, index) => {
            const image = tiles[index]!;
            const opensRest = more > 0 && index === layout.tiles.length - 1;
            return (
              <div
                key={image.path}
                className="absolute p-px *:size-full [&_img]:max-w-none"
                style={{
                  insetInlineStart: `${tile.x * 100}%`,
                  top: `${tile.y * 100}%`,
                  width: `${tile.width * 100}%`,
                  height: `${tile.height * 100}%`,
                }}
              >
                <AlbumPicture
                  image={image}
                  environmentId={environmentId}
                  style={TILE_STYLE}
                  className="object-top"
                />
                {opensRest ? (
                  <button
                    type="button"
                    aria-label={gt`Show ${{ count: more }} more`}
                    onClick={() => setExpanded(true)}
                    className="absolute inset-0 m-px cursor-pointer bg-black/55 text-xl font-semibold text-white tabular-nums transition-colors hover:bg-black/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    +{more}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-2" data-image-gallery>
          {(expanded ? images : tiles).map((image) => (
            <AlbumPicture
              key={image.path}
              image={image}
              environmentId={environmentId}
              maxHeightRem={expanded ? 8 : 18}
              className="rounded-xl"
            />
          ))}
        </div>
      )}
      {first ? (
        <div className="mt-1 flex min-h-6 items-center gap-2 px-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 truncate" dir="auto">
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
          </span>
          {expandedByUser ? (
            <InlineButton onClick={() => setExpanded(false)}>{gt`Show less`}</InlineButton>
          ) : layout === null && !expanded && more > 0 ? (
            <InlineButton onClick={() => setExpanded(true)}>
              {gt`Show ${{ count: more }} more`}
            </InlineButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
