import * as Atom from "effect/reactivity/Atom";

export function holdBrowserTraceUploads() {
  return () => {};
}

export const browserTraceUploadAtom = Atom.make(() => null).pipe(
  Atom.withLabel("web-browser-trace-upload"),
);
