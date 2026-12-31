import * as Atom from "effect/reactivity/Atom";

/** The item a thread's feed scrolls to next, by thread key. The open feed clears it on arrival. */
export const threadRevealAtom = Atom.family((_threadKey: string) => Atom.make<string | null>(null));
