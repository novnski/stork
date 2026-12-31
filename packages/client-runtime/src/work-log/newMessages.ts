export type ChatRow = {
  readonly createdAt?: string | null;
  readonly message?: { readonly role: string; readonly createdBy?: string | null | undefined };
} & ({ readonly kind: string } | { readonly type: string });

/** The part of a chat that arrived while the user was somewhere else. */
interface AwaySpan {
  /** The newest thing the user had seen. */
  readonly seenAt: string;
  /** The newest thing in the chat when they came back; null while they are still away. */
  readonly backAt: string | null;
}

const rowKind = (row: ChatRow) => ("kind" in row ? row.kind : row.type);

const isAgentMessage = (row: ChatRow) => {
  const kind = rowKind(row);
  return kind === "sent-message" || (kind === "message" && row.message?.role !== "user");
};

// An agent or a schedule can write into the chat too; only the user's own words mean they were here.
const isOwnMessage = (row: ChatRow) =>
  row.message?.role === "user" && row.message.createdBy !== "agent";

const isAgentContent = (row: ChatRow) => {
  const kind = rowKind(row);
  return isAgentMessage(row) || kind === "thoughts" || kind === "viewed-images";
};

/** The rows that joined the end of an open chat, as opposed to history loaded above it. */
export function arrivedRows<Row extends ChatRow>(
  previous: ReadonlyArray<Row>,
  rows: ReadonlyArray<Row>,
  idOf: (row: Row) => string,
): ReadonlyArray<Row> {
  if (previous.length === 0 || previous === rows) return [];
  const known = new Set(previous.map(idOf));
  // Typing is always last, so a new message lands before it.
  const lastKnown = rows.findLastIndex(
    (row) => rowKind(row) !== "chat-presence" && known.has(idOf(row)),
  );
  return lastKnown === -1 ? [] : rows.slice(lastKnown + 1).filter((row) => !known.has(idOf(row)));
}

/**
 * The row the "New messages" line sits above, or -1. A chat with nothing seen above the line has
 * no use for one, and a reply from the user ends it.
 */
function newMessagesStart(rows: ReadonlyArray<ChatRow>, span: AwaySpan | null): number {
  if (span === null) return -1;
  const seenMs = Date.parse(span.seenAt);
  const backMs = span.backAt === null ? Infinity : Date.parse(span.backAt);
  let start = -1;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]!;
    const own = isOwnMessage(row);
    if (!own && !isAgentContent(row)) continue;
    const at = Date.parse(row.createdAt ?? "");
    if (at <= seenMs) return start;
    if (own) return -1;
    if (at <= backMs) start = index;
  }
  return -1;
}

/** How many agent messages came after what the user has seen. */
function newMessageCount(rows: ReadonlyArray<ChatRow>, seenAt: string): number {
  const seenMs = Date.parse(seenAt);
  let count = 0;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]!;
    if (!isAgentMessage(row)) continue;
    if (!(Date.parse(row.createdAt ?? "") > seenMs)) return count;
    count += 1;
  }
  return count;
}

/** The time of the newest row up to `end`, for remembering how far the user has read. */
function seenThrough(rows: ReadonlyArray<ChatRow>, end = rows.length): string | null {
  for (let index = Math.min(end, rows.length) - 1; index >= 0; index -= 1) {
    const row = rows[index]!;
    if (row.createdAt && (isAgentContent(row) || row.message !== undefined)) return row.createdAt;
  }
  return null;
}

const laterOf = (a: string | null | undefined, b: string | null | undefined) =>
  !a ? (b ?? null) : !b || Date.parse(a) >= Date.parse(b) ? a : b;

/** One stay in a chat: what was new on opening it, and what came while the user looked away. */
export interface ChatVisit {
  readonly threadKey: string;
  readonly viewed: boolean;
  readonly span: AwaySpan | null;
  /** The newest row when the user last looked away; null while they are here. */
  readonly awaySince: string | null;
}

export function openChatVisit(input: {
  readonly threadKey: string;
  readonly viewed: boolean;
  /** How far this client saw the user read, which the server can hear about late. */
  readonly readAt: string | null;
  readonly lastVisitedAt: string | null | undefined;
  /** The chat's newest change; null for a chat the client does not list. */
  readonly updatedAt: string | null;
}): ChatVisit {
  const { threadKey, viewed, updatedAt } = input;
  const seenAt = laterOf(input.readAt, input.lastVisitedAt);
  const caughtUp =
    seenAt === null || updatedAt === null || Date.parse(seenAt) >= Date.parse(updatedAt);
  return {
    threadKey,
    viewed,
    span: caughtUp ? null : { seenAt, backAt: updatedAt },
    awaySince: null,
  };
}

/**
 * Follows the user looking away and coming back, and names the row the "New messages" line sits
 * above. Returns the same visit while nothing about it changed. Coming back counts once the rows
 * are `caughtUp`: what the agent wrote meanwhile can reach a suspended client after its return.
 */
export function followChatVisit(
  visit: ChatVisit,
  looking: boolean,
  rows: ReadonlyArray<ChatRow>,
  caughtUp = true,
): { readonly visit: ChatVisit; readonly startIndex: number } {
  const viewed = looking && (visit.viewed || caughtUp);
  const away = visit.awaySince === null ? null : { seenAt: visit.awaySince, backAt: null };
  const awayStart = newMessagesStart(rows, away);
  let next = visit;
  if (visit.viewed !== viewed) {
    next = {
      ...visit,
      viewed,
      awaySince: viewed ? null : seenThrough(rows),
      span:
        viewed && away !== null && awayStart !== -1
          ? { seenAt: away.seenAt, backAt: seenThrough(rows) }
          : visit.span,
    };
  }
  return {
    visit: next,
    startIndex: awayStart === -1 ? newMessagesStart(rows, next.span) : awayStart,
  };
}

const REMEMBERED_CHATS = 100;

/** How far the user has read in each chat, in this client's memory. */
export function createReadLedger() {
  const readAtByThread = new Map<string, string>();
  return {
    readAt: (threadKey: string) => readAtByThread.get(threadKey) ?? null,
    /** Marks `rows` before `end` as read and returns how many agent messages are left. */
    read: (threadKey: string, rows: ReadonlyArray<ChatRow>, end: number): number => {
      const readAt = laterOf(readAtByThread.get(threadKey), seenThrough(rows, end));
      if (readAt === null) return 0;
      readAtByThread.delete(threadKey);
      readAtByThread.set(threadKey, readAt);
      if (readAtByThread.size > REMEMBERED_CHATS) {
        readAtByThread.delete(readAtByThread.keys().next().value!);
      }
      return newMessageCount(rows, readAt);
    },
  };
}
