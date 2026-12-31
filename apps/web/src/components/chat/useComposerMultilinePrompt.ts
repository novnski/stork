import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { observeResize } from "../../lib/observeResize";

function measureComposerMultilinePrompt(
  body: HTMLElement,
  inlineSpace: HTMLElement | null,
): boolean | null {
  const editor = body.querySelector<HTMLElement>('[data-testid="composer-editor"]');
  if (!editor || editor.clientWidth === 0) return null;
  if (editor.scrollHeight > editor.clientHeight) return true;

  const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight);
  const range = document.createRange();
  range.selectNodeContents(editor);
  const bounds = range.getBoundingClientRect();
  if (bounds.height > lineHeight + 1) return true;

  if (inlineSpace && !inlineSpace.hidden) {
    // Keep the block height check above for headings. Only the text width can tell
    // whether a full-width paragraph fits back between the controls.
    const block = editor.firstElementChild;
    if (block) range.selectNodeContents(block);
    return range.getBoundingClientRect().width + 1 > inlineSpace.getBoundingClientRect().width;
  }

  const bodyStyle = getComputedStyle(body);
  const availableWidth =
    body.getBoundingClientRect().width -
    Number.parseFloat(bodyStyle.paddingLeft) -
    Number.parseFloat(bodyStyle.paddingRight);
  return bounds.width > availableWidth + 1;
}

/** Whether the prompt wraps, and the ref callback that measures it on the composer body. */
export function useComposerMultilinePrompt(): readonly [
  boolean,
  (body: HTMLElement | null) => (() => void) | undefined,
] {
  const [isMultiline, setIsMultiline] = useState(false);
  const measuredMultiline = useRef(false);
  const observeBody = (body: HTMLElement | null) => {
    if (!body) return;
    const inlineSpace =
      body.parentElement?.querySelector<HTMLElement>("[data-composer-inline-space]") ?? null;
    let frame: number | null = null;
    const measure = () => {
      const next = measureComposerMultilinePrompt(body, inlineSpace);
      if (next === null || next === measuredMultiline.current) return;
      measuredMultiline.current = next;
      setIsMultiline(next);
    };
    // Resize delivers before paint. Text can also shrink back to fit without resizing
    // the expanded editor, so batch those mutations into one layout read.
    const scheduleMeasure = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        // The layout has to be final before resize observers report the composer's height.
        flushSync(measure);
      });
    };
    scheduleMeasure();
    const editor = body.querySelector<HTMLElement>('[data-testid="composer-editor"]');
    const targets = [body];
    if (editor) targets.push(editor);
    if (inlineSpace) targets.push(inlineSpace);
    const stopObserving = observeResize(targets, measure);
    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(body, { childList: true, characterData: true, subtree: true });
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      stopObserving();
      mutationObserver.disconnect();
    };
  };
  return [isMultiline, observeBody] as const;
}
