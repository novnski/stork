import { observeResize } from "~/lib/observeResize";

const GROWTH_TIMING: KeyframeAnimationOptions = {
  duration: 220,
  easing: "cubic-bezier(0.32, 0.72, 0, 1)",
};

interface ComposerGeometry {
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
  readonly text: { readonly left: number; readonly top: number; readonly height: number };
  readonly controlsTop: number;
}

/** How far each part still is from its place. */
interface GrowthOffset {
  readonly cardTop: number;
  readonly cardBottom: number;
  readonly textLeft: number;
  readonly textTop: number;
  /** Lines at the end of the text that are not uncovered yet. */
  readonly textHidden: number;
  readonly controlsTop: number;
}

const AT_REST: GrowthOffset = {
  cardTop: 0,
  cardBottom: 0,
  textLeft: 0,
  textTop: 0,
  textHidden: 0,
  controlsTop: 0,
};

/**
 * Lets the composer grow and shrink in one motion. The layout is final at once, so the chat above
 * makes room a single time; what moves is the painted card (`--composer-grow-*` in
 * ComposerSurface), the text, and the controls when the card grows downwards.
 */
export function observeComposerGrowth(form: HTMLElement | null): (() => void) | undefined {
  if (!form) return undefined;
  const shell = form.closest<HTMLElement>('[data-slot="composer-shell"]');
  const host = form.closest<HTMLElement>('[data-slot="composer-host"]');
  const canvas = form.closest<HTMLElement>("[data-chat-canvas]");
  const view = form.ownerDocument.defaultView;
  if (!shell || !host || !view) return undefined;
  const reducedMotion = view.matchMedia("(prefers-reduced-motion: reduce)");
  let last: ComposerGeometry | null = null;
  let running: {
    readonly clock: Animation;
    readonly animations: ReadonlyArray<Animation>;
    readonly from: GrowthOffset;
  } | null = null;

  const part = (name: string) => form.querySelector<HTMLElement>(`[data-composer-part="${name}"]`);

  const read = (text: HTMLElement, controls: HTMLElement): ComposerGeometry => {
    const card = host.getBoundingClientRect();
    const words = text.getBoundingClientRect();
    return {
      width: card.width,
      top: card.top,
      bottom: card.bottom,
      text: { left: words.left, top: words.top, height: words.height },
      controlsTop: controls.getBoundingClientRect().top,
    };
  };

  const stop = (): GrowthOffset => {
    if (running === null) return AT_REST;
    const left = 1 - (running.clock.effect?.getComputedTiming().progress ?? 1);
    const { from } = running;
    for (const animation of running.animations) animation.cancel();
    running = null;
    return {
      cardTop: from.cardTop * left,
      cardBottom: from.cardBottom * left,
      textLeft: from.textLeft * left,
      textTop: from.textTop * left,
      textHidden: from.textHidden * left,
      controlsTop: from.controlsTop * left,
    };
  };

  const settle = (moved: boolean) => {
    const text = part("text");
    const controls = part("controls");
    const rest = stop();
    if (!text || !controls || controls.getClientRects().length === 0) {
      last = null;
      return;
    }
    const previous = last;
    const next = read(text, controls);
    last = next;
    if (moved || !previous || previous.width !== next.width || reducedMotion.matches) return;
    // A sent message leaves the placeholder behind, which has nowhere to come from.
    const empty = !text.querySelector("[contenteditable]")?.textContent;
    const from: GrowthOffset = {
      cardTop: previous.top - next.top + rest.cardTop,
      cardBottom: next.bottom - previous.bottom + rest.cardBottom,
      textLeft: empty ? 0 : previous.text.left - next.text.left + rest.textLeft,
      textTop: empty ? 0 : previous.text.top - next.text.top + rest.textTop,
      textHidden: Math.max(0, next.text.height - previous.text.height + rest.textHidden),
      controlsTop: previous.controlsTop - next.controlsTop + rest.controlsTop,
    };
    if (Math.abs(from.cardTop) < 1 && Math.abs(from.cardBottom) < 1) return;
    const clock = shell.animate(
      {
        "--composer-grow-top": [`${from.cardTop}px`, "0px"],
        "--composer-grow-bottom": [`${from.cardBottom}px`, "0px"],
      },
      GROWTH_TIMING,
    );
    const slide = (element: HTMLElement, x: number, y: number) =>
      element.animate({ transform: [`translate(${x}px, ${y}px)`, "none"] }, GROWTH_TIMING);
    running = {
      clock,
      from,
      animations: [
        clock,
        slide(text, from.textLeft, from.textTop),
        text.animate(
          { clipPath: [`inset(-0.5rem -0.5rem ${from.textHidden}px)`, "inset(-0.5rem)"] },
          GROWTH_TIMING,
        ),
        ...[part("attach"), controls].flatMap((element) =>
          element ? [slide(element, 0, from.controlsTop)] : [],
        ),
      ],
    };
  };

  const text = part("text");
  const stopObserving = observeResize(
    [host, ...(text ? [text] : []), ...(canvas ? [canvas] : [])],
    (entries) => settle(entries.some((entry) => entry.target === canvas)),
  );
  return () => {
    stopObserving();
    stop();
  };
}

const chatGlides = new WeakMap<Element, { readonly animation: Animation; readonly from: number }>();

/**
 * Carries the chat along with the composer. `content` was just scrolled by `distance` to stay above
 * the composer's new edge; it starts from where it was and moves with the card.
 */
export function glideChatWithComposer(content: Element, distance: number) {
  const view = content.ownerDocument.defaultView;
  if (!view || view.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const running = chatGlides.get(content);
  const left = 1 - (running?.animation.effect?.getComputedTiming().progress ?? 1);
  running?.animation.cancel();
  const from = distance + (running?.from ?? 0) * left;
  const animation = content.animate(
    { transform: [`translateY(${from}px)`, "none"] },
    GROWTH_TIMING,
  );
  chatGlides.set(content, { animation, from });
}
