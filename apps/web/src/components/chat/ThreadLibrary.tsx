import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import type { ThreadActivitySummary } from "@novnski/client-runtime/work-log/thread-activity";
import type { EnvironmentId, TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { AppWindowIcon, ImageIcon, MessageCircleIcon } from "@novnski/icons";
import { T, useGT, useMessages } from "gt-react";
import {
  useEffect,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { observeIntersection } from "~/lib/observeIntersection";
import { useThreadHistory } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { textDirection } from "~/textDirection";
import { useRefusedAssets } from "../../assets/assetUrls";
import { formatDayAwareTimestamp } from "../../timestampFormat";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { ChatMarkdownAssetImage } from "./ChatMarkdownMedia";
import type { ExpandedImagePreview } from "./ExpandedImagePreview";
import { LibraryHtmlRender } from "./HtmlRenderFrame";
import { PanelEmptyState } from "./PanelEmptyState";

interface ThreadLibraryProps {
  readonly activity: Pick<ThreadActivitySummary, "uploads" | "viewedImages" | "sharedVisuals">;
  readonly threadRef: ScopedThreadRef;
  readonly workspaceRoot: string | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
  readonly onRevealItem?: ((itemId: string) => void) | undefined;
}

/** Everything visual in the thread, newest first, each with the way back to its place in the chat. */
export function ThreadLibrary(props: ThreadLibraryProps) {
  const { activity, threadRef, workspaceRoot, onImageExpand, onRevealItem } = props;
  const history = useThreadHistory(threadRef);
  const empty =
    activity.uploads.length === 0 &&
    activity.viewedImages.length === 0 &&
    activity.sharedVisuals.length === 0;
  const imageCount = activity.uploads.length + activity.viewedImages.length;
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const m = useMessages();
  const time = (at: string) =>
    formatDayAwareTimestamp(at, timestampFormat, undefined, undefined, m);
  const showInChat = (itemId: TurnItemId) =>
    onRevealItem ? () => onRevealItem(itemId) : undefined;

  if (empty && !history.hasMoreHistory) {
    return (
      <PanelEmptyState icon={ImageIcon} title={<T>No images yet</T>}>
        <T>Pictures you send and everything the agent looks at collect here.</T>
      </PanelEmptyState>
    );
  }

  return (
    <>
      {activity.sharedVisuals.length > 0 ? (
        <LibrarySection title={<T>Shared visuals</T>} count={activity.sharedVisuals.length}>
          <div className="rounded-2xl border border-border/70 bg-card p-1.5">
            {activity.sharedVisuals.map((visual) => (
              <div
                key={visual.id}
                className="flex items-center gap-1 rounded-xl hover:bg-accent/60"
              >
                <button
                  type="button"
                  onClick={() =>
                    onRevealItem?.(visual.kind === "mcp-app" ? "mcp-app:" + visual.id : visual.id)
                  }
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
                >
                  <span
                    aria-hidden
                    className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  >
                    <AppWindowIcon className="size-4.5" />
                  </span>
                  <span className="min-w-0">
                    <span
                      className="block truncate text-chrome font-medium"
                      dir={textDirection(visual.title)}
                    >
                      {visual.title}
                    </span>
                    <span className="block text-xs/4 text-muted-foreground tabular-nums">
                      {time(visual.createdAt)}
                    </span>
                  </span>
                </button>
                {visual.kind === "html-render" ? (
                  <span className="pe-1.5">
                    <LibraryHtmlRender threadRef={threadRef} render={visual.render} />
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </LibrarySection>
      ) : null}
      {activity.uploads.length > 0 ? (
        <LibraryPhotos
          title={<T>Attachments</T>}
          environmentId={threadRef.environmentId}
          workspaceRoot={workspaceRoot}
          onImageExpand={onImageExpand}
          photos={activity.uploads.map((image) => ({
            key: image.id,
            name: image.name,
            time: time(image.createdAt),
            alt: image.name,
            resource: {
              _tag: "attachment",
              attachmentId: image.id,
              fileName: image.name,
              mimeType: image.mimeType,
              disposition: "inline",
            },
            srcFragment: "",
            onShowInChat: showInChat(image.itemId),
          }))}
        />
      ) : null}
      {activity.viewedImages.length > 0 ? (
        <LibraryPhotos
          title={<T>Viewed by agent</T>}
          environmentId={threadRef.environmentId}
          workspaceRoot={workspaceRoot}
          onImageExpand={onImageExpand}
          photos={activity.viewedImages.flatMap((image) => {
            const asset = resolveViewedImageAsset(image.path, {
              threadId: threadRef.threadId,
              workspaceRoot,
            });
            return asset
              ? [
                  {
                    key: image.path,
                    name: image.label,
                    time: time(image.createdAt),
                    ...asset,
                    pending: image.pending,
                    srcFragment: "",
                    onShowInChat: showInChat(image.itemId),
                  },
                ]
              : [];
          })}
        />
      ) : null}
      {history.hasMoreHistory ? (
        <LibraryHistory
          key={`${threadRef.environmentId}:${threadRef.threadId}`}
          threadRef={threadRef}
          imageCount={imageCount}
          loading={history.loading}
          failed={history.error !== null}
        />
      ) : null}
    </>
  );
}

function LibrarySection(props: {
  readonly title: ReactNode;
  readonly count: number;
  readonly children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between px-1 text-xs font-medium text-muted-foreground">
        <h4 className="font-medium">{props.title}</h4>
        <span className="tabular-nums">{props.count}</span>
      </div>
      {props.children}
    </section>
  );
}

const PHOTO_STYLE: CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };

interface LibraryPhoto {
  readonly key: string;
  readonly name: string;
  readonly time: string;
  readonly alt: string;
  readonly resource: ComponentProps<typeof ChatMarkdownAssetImage>["resource"];
  readonly srcFragment: string;
  readonly pending?: boolean;
  readonly onShowInChat: (() => void) | undefined;
}

/** A photo grid, as a messaging app keeps the media of a chat. */
function LibraryPhotos(props: {
  readonly title: ReactNode;
  readonly environmentId: EnvironmentId;
  readonly workspaceRoot: string | undefined;
  readonly photos: ReadonlyArray<LibraryPhoto>;
  readonly onImageExpand: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const gt = useGT();
  const refused = useRefusedAssets(
    props.environmentId,
    props.photos.map((photo) => photo.resource),
  );
  const available = props.photos.filter((photo, index) => photo.pending || !refused.has(index));
  const gone = props.photos.length - available.length;
  return (
    <LibrarySection title={props.title} count={available.length}>
      {available.length > 0 ? (
        <div
          className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1 overflow-hidden rounded-2xl"
          data-image-gallery
        >
          {available.map((photo) => (
            <div
              key={photo.key}
              className="group/photo relative aspect-square min-w-0 overflow-hidden rounded-md bg-muted *:first:size-full"
            >
              <ChatMarkdownAssetImage
                environmentId={props.environmentId}
                resource={photo.resource}
                pending={photo.pending}
                alt={photo.alt}
                srcFragment={photo.srcFragment}
                workspaceRoot={props.workspaceRoot}
                style={PHOTO_STYLE}
                framed={false}
                className="max-w-none"
                onImageExpand={props.onImageExpand}
                onShowInChat={photo.onShowInChat}
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col bg-linear-to-t from-black/75 to-transparent px-2 pt-6 pb-1.5 text-2xs/3.5 text-white opacity-0 transition-opacity group-focus-within/photo:opacity-100 group-hover/photo:opacity-100">
                <span dir="ltr" className="truncate font-medium">
                  {photo.name}
                </span>
                <span className="truncate text-white/75 tabular-nums">{photo.time}</span>
              </span>
              {photo.onShowInChat ? (
                <SharedTooltipTrigger
                  label={gt`Show in chat`}
                  render={
                    <button
                      type="button"
                      aria-label={gt`Show ${{ name: photo.name }} in chat`}
                      onClick={photo.onShowInChat}
                      className="absolute end-1 top-1 flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition-opacity outline-none group-hover/photo:opacity-100 hover:bg-black/75 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:size-8 pointer-coarse:opacity-100"
                    />
                  }
                >
                  <MessageCircleIcon aria-hidden className="size-3.5" />
                </SharedTooltipTrigger>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {gone > 0 ? (
        <p className="px-1 text-xs text-muted-foreground">
          {gt`${{ count: gone }} no longer available`}
        </p>
      ) : null}
    </LibrarySection>
  );
}

/** Reads further back while the end of the library is in view. */
function LibraryHistory(props: {
  readonly threadRef: ScopedThreadRef;
  readonly imageCount: number;
  readonly loading: boolean;
  readonly failed: boolean;
}) {
  const { threadRef, imageCount, loading, failed } = props;
  const { environmentId, threadId } = threadRef;
  const loadEarlierHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    label: "load earlier thread history",
    reportFailure: false,
  });
  const [inView, setInView] = useState(false);
  const [search, setSearch] = useState({ imageCount, loading, pages: 0 });
  const currentSearch = nextLibrarySearch(search, { imageCount, loading });
  if (currentSearch !== search) setSearch(currentSearch);
  const waits = failed || librarySearchAsks(currentSearch);
  // oxlint-disable-next-line acvila/no-unreasoned-state-sync -- pages the library while its end stays on screen, which only the browser's layout knows
  useEffect(() => {
    if (!inView || loading || waits) return;
    void loadEarlierHistory({ environmentId, input: { threadId } });
  }, [environmentId, inView, loadEarlierHistory, loading, threadId, waits]);

  return (
    <div
      ref={(element) => {
        if (!element) return;
        return observeIntersection(element, (entry) => setInView(entry.isIntersecting), {
          rootMargin: "400px",
        });
      }}
      className="flex min-h-10 items-center justify-center text-xs text-muted-foreground"
    >
      {waits && !loading ? (
        <Button
          variant="ghost-muted"
          size="xs"
          onClick={() => {
            setSearch({ imageCount, loading, pages: 0 });
            void loadEarlierHistory({ environmentId, input: { threadId } });
          }}
        >
          <T>Look further back</T>
        </Button>
      ) : (
        <span role="status" className="inline-flex items-center gap-2">
          <Spinner className="size-3.5" />
          <T>Looking for earlier images…</T>
        </span>
      )}
    </div>
  );
}
