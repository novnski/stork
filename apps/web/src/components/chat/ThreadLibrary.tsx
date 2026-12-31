import {
  librarySearchAsks,
  nextLibrarySearch,
} from "@novnski/client-runtime/work-log/library-search";
import { resolveViewedImageAsset } from "@novnski/client-runtime/work-log/presentation";
import type { ThreadActivitySummary } from "@novnski/client-runtime/work-log/thread-activity";
import type { TurnItemId } from "@novnski/contracts/baseSchemas";
import type { ScopedThreadRef } from "@novnski/contracts/environment";
import { ChevronRightIcon, ImageIcon } from "@novnski/icons";
import { T, useGT, useMessages } from "gt-react";
import { useEffect, useState, type ReactNode } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { observeIntersection } from "~/lib/observeIntersection";
import { useThreadHistory } from "~/state/entities";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { textDirection } from "~/textDirection";
import { formatDayAwareTimestamp } from "../../timestampFormat";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { ChatMarkdownAssetImage } from "./ChatMarkdownMedia";
import type { ExpandedImagePreview } from "./ExpandedImagePreview";
import { LibraryHtmlRender } from "./HtmlRenderFrame";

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
      <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border/75 px-4 py-6 text-center">
        <ImageIcon aria-hidden className="size-4 text-muted-foreground/70" />
        <p className="text-xs text-muted-foreground">
          <T>Images the agent reads or captures appear here.</T>
        </p>
      </div>
    );
  }

  return (
    <>
      {activity.sharedVisuals.length > 0 ? (
        <LibrarySection title={<T>Shared visuals</T>} count={activity.sharedVisuals.length}>
          <div className="flex flex-col gap-1.5">
            {activity.sharedVisuals.map((visual) => (
              <div
                key={visual.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-background/80 px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    onRevealItem?.(visual.kind === "mcp-app" ? "mcp-app:" + visual.id : visual.id)
                  }
                  className="min-w-0 flex-1 cursor-pointer text-left hover:underline"
                >
                  <span
                    className="block truncate text-chrome font-medium"
                    dir={textDirection(visual.title)}
                  >
                    {visual.title}
                  </span>
                  <span className="text-xs text-muted-foreground">{time(visual.createdAt)}</span>
                </button>
                {visual.kind === "html-render" ? (
                  <LibraryHtmlRender threadRef={threadRef} render={visual.render} />
                ) : (
                  <ChevronRightIcon className="size-4" aria-hidden />
                )}
              </div>
            ))}
          </div>
        </LibrarySection>
      ) : null}
      {activity.uploads.length > 0 ? (
        <LibrarySection title={<T>Attachments</T>} count={activity.uploads.length}>
          <div className="grid grid-cols-2 gap-2" data-image-gallery>
            {activity.uploads.map((image) => (
              <LibraryTile
                key={image.id}
                name={image.name}
                detail={time(image.createdAt)}
                onShowInChat={showInChat(image.itemId)}
              >
                <ChatMarkdownAssetImage
                  environmentId={threadRef.environmentId}
                  resource={{
                    _tag: "attachment",
                    attachmentId: image.id,
                    fileName: image.name,
                    mimeType: image.mimeType,
                    disposition: "inline",
                  }}
                  alt={image.name}
                  maxHeightRem={7}
                  onImageExpand={onImageExpand}
                  onShowInChat={showInChat(image.itemId)}
                />
              </LibraryTile>
            ))}
          </div>
        </LibrarySection>
      ) : null}
      {activity.viewedImages.length > 0 ? (
        <LibrarySection title={<T>Viewed by agent</T>} count={activity.viewedImages.length}>
          <div className="grid grid-cols-2 gap-2" data-image-gallery>
            {activity.viewedImages.map((entry) => {
              const asset = resolveViewedImageAsset(entry.path, {
                threadId: threadRef.threadId,
                workspaceRoot,
              });
              return asset ? (
                <LibraryTile
                  key={entry.path}
                  name={entry.label}
                  detail={time(entry.createdAt)}
                  onShowInChat={showInChat(entry.itemId)}
                >
                  <ChatMarkdownAssetImage
                    environmentId={threadRef.environmentId}
                    resource={asset.resource}
                    pending={entry.pending}
                    alt={asset.alt}
                    srcFragment={asset.srcFragment}
                    knownSize={entry.dimensions}
                    workspaceRoot={workspaceRoot}
                    maxHeightRem={7}
                    unavailableAs="chip"
                    onImageExpand={onImageExpand}
                    onShowInChat={showInChat(entry.itemId)}
                  />
                </LibraryTile>
              ) : null;
            })}
          </div>
        </LibrarySection>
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

function LibraryTile(props: {
  readonly name: string;
  readonly detail: string;
  readonly onShowInChat: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const caption = (
    <>
      <span dir="ltr" className="block truncate font-medium text-foreground">
        {props.name}
      </span>
      <span className="block truncate text-muted-foreground tabular-nums">{props.detail}</span>
    </>
  );
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border/75 bg-card p-2 text-xs">
      <div className="flex h-28 items-center justify-center">{props.children}</div>
      {props.onShowInChat ? (
        <SharedTooltipTrigger
          label={gt`Show in chat`}
          render={
            <button
              type="button"
              onClick={props.onShowInChat}
              className="-mx-1 min-w-0 cursor-pointer rounded-md px-1 py-0.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
            />
          }
        >
          {caption}
        </SharedTooltipTrigger>
      ) : (
        <div className="min-w-0 py-0.5">{caption}</div>
      )}
    </div>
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
