import { workEntryViewedImagePath, type WorkLogPresentationEntry } from "./presentation.ts";

/**
 * What a step adds to the chat view, which leaves tool calls out: the agent's thinking or an image
 * it opened. A thought or read still running belongs to the live status row instead.
 */
export function chatTrailKind(entry: WorkLogPresentationEntry): "thoughts" | "images" | null {
  if (entry.itemType === "reasoning") {
    return entry.toolLifecycleStatus !== "inProgress" && entry.detail?.trim() ? "thoughts" : null;
  }
  return workEntryViewedImagePath(entry) === null ? null : "images";
}

export interface ChatTrailGroup<Work> {
  readonly kind: "thoughts" | "images";
  /** Index of the conversation row the group comes before; the row count puts it at the end. */
  readonly before: number;
  readonly work: ReadonlyArray<Work>;
}

/**
 * Places the thread's thoughts and viewed images between its conversation rows. Steps of one kind
 * with only tool calls between them share a group, so images opened in a row read as one album.
 */
export function chatTrailGroups<Work>(input: {
  /** The thread in order: a step, or the id of the row another entry may have become. */
  readonly steps: Iterable<{ readonly work: Work } | { readonly rowId: string }>;
  readonly kindOf: (work: Work) => "thoughts" | "images" | null;
  readonly rowIds: ReadonlyArray<string>;
}): ReadonlyArray<ChatTrailGroup<Work>> {
  const indexById = new Map(input.rowIds.map((id, index) => [id, index]));
  const groups: ChatTrailGroup<Work>[] = [];
  let open: Array<{ readonly kind: "thoughts" | "images"; readonly work: Work[] }> = [];
  let lastIndex = -1;
  const place = (before: number) => {
    for (const { kind, work } of open) groups.push({ kind, before, work });
    open = [];
  };
  for (const step of input.steps) {
    if ("work" in step) {
      const kind = input.kindOf(step.work);
      if (kind === null) continue;
      const last = open.at(-1);
      if (last?.kind === kind) last.work.push(step.work);
      else open.push({ kind, work: [step.work] });
      continue;
    }
    const index = indexById.get(step.rowId);
    // Hidden entries have no row, and a row held at the end is not where its entry sits.
    if (index === undefined || index <= lastIndex) continue;
    place(index);
    lastIndex = index;
  }
  place(input.rowIds.length);
  return groups;
}

/** Splices rows built from {@link chatTrailGroups} into the conversation they were placed in. */
export function insertChatTrail<Row, Work>(
  rows: ReadonlyArray<Row>,
  groups: ReadonlyArray<ChatTrailGroup<Work>>,
  rowOf: (group: ChatTrailGroup<Work>) => Row,
): Row[] {
  const result: Row[] = [];
  let next = 0;
  for (let index = 0; index <= rows.length; index += 1) {
    while (groups[next]?.before === index) result.push(rowOf(groups[next++]!));
    if (index < rows.length) result.push(rows[index]!);
  }
  return result;
}
