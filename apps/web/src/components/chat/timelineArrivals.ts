const PENDING_ARRIVAL_MS = 500;
const TALL_ROW_PX = 180;
const RISE = "cubic-bezier(0.22, 1.12, 0.36, 1)";

/** Rows that arrived but are not mounted yet; the list can mount them a frame later. */
const pendingArrivals = new Map<string, number>();

export function announceArrivals(viewport: HTMLElement | null, rowIds: ReadonlyArray<string>) {
  if (viewport === null || rowIds.length === 0) return;
  const mounted = new Map(
    Array.from(viewport.querySelectorAll<HTMLElement>("[data-timeline-row-id]"), (row) => [
      row.dataset.timelineRowId,
      row,
    ]),
  );
  for (const id of rowIds) {
    const row = mounted.get(id);
    if (row) animateArrival(row);
    else pendingArrivals.set(id, performance.now() + PENDING_ARRIVAL_MS);
  }
}

/** Ref for a timeline row: plays the arrival the list announced before it mounted the row. */
export function playPendingArrival(row: HTMLElement | null) {
  const id = row?.dataset.timelineRowId;
  if (!row || id === undefined) return;
  const expiresAt = pendingArrivals.get(id);
  if (expiresAt === undefined) return;
  pendingArrivals.delete(id);
  if (performance.now() < expiresAt) animateArrival(row);
}

function animateArrival(row: HTMLElement) {
  const content = row.firstElementChild;
  const view = row.ownerDocument.defaultView;
  if (
    !(content instanceof HTMLElement) ||
    view === null ||
    view.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  if (row.dataset.messageRole === "user") {
    // The words leave the composer: they start where they were typed and settle into the bubble.
    const bubble = content.querySelector("[data-user-message-bubble]") ?? content;
    const composer = row
      .closest("[data-chat-canvas]")
      ?.querySelector("[data-chat-composer-surface]")
      ?.getBoundingClientRect();
    const box = bubble.getBoundingClientRect();
    const fromLeft = composer && box.height < TALL_ROW_PX ? composer.left + 24 - box.left : 0;
    content.animate(
      [
        { transform: `translate(${Math.min(0, fromLeft)}px, 64px)`, opacity: 0.35 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 420, easing: RISE },
    );
    return;
  }
  const tall = content.getBoundingClientRect().height >= TALL_ROW_PX;
  content.style.transformOrigin = "0 100%";
  content.animate(
    [
      { transform: tall ? "translateY(16px)" : "translateY(6px) scale(0.72)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    { duration: tall ? 260 : 340, easing: RISE },
  );
}
