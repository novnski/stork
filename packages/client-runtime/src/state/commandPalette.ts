import type { EnvironmentProject } from "./shell.ts";
import { insertLead } from "./threadSearch.ts";
import {
  foldSearchQuery,
  isMessagePhraseMatch,
  isWholeNameMatch,
  PALETTE_SECONDARY_LIMIT,
  PALETTE_THREAD_LIMIT,
  rankSearchGroups,
  scoreSearchTerms,
  scoreThreadSearch,
  type SearchMatchHint,
  type SearchRange,
  type SearchTermsMatch,
  type ThreadSearchSubject,
} from "@novnski/shared/paletteSearch";
import { msg, type Msg } from "gt-i18n";

export const COMMAND_PALETTE_SCOPES = ["all", "chats", "actions", "settings"] as const;
export type CommandPaletteScope = (typeof COMMAND_PALETTE_SCOPES)[number];

export const COMMAND_PALETTE_SCOPE_LABELS: Readonly<Record<CommandPaletteScope, string | Msg>> = {
  all: msg({ context: "command palette filter tab showing all categories" })`All`,
  chats: msg({ context: "command palette filter tab for chats" })`Chats`,
  actions: msg({ context: "command palette filter tab for actions" })`Actions`,
  settings: msg({ context: "command palette filter tab for settings" })`Settings`,
};

export type MobileCommandPaletteSectionKind =
  | "recent-chats"
  | "chats"
  | "new-chat"
  | "actions"
  | "workspace"
  | "this-chat"
  | "settings";

export const MOBILE_COMMAND_PALETTE_SECTION_LABELS: Readonly<
  Record<MobileCommandPaletteSectionKind, string | Msg>
> = {
  "recent-chats": msg("Recent chats"),
  chats: msg({ context: "command palette section heading for chats" })`Chats`,
  "new-chat": msg({ context: "group heading for creating a new chat" })`New`,
  actions: msg("Actions"),
  workspace: msg("Workspace"),
  "this-chat": msg("This chat"),
  settings: msg("Settings"),
};

export function mobileCommandPaletteSectionKind(
  item: MobileCommandPaletteResult,
  scope: CommandPaletteScope,
): MobileCommandPaletteSectionKind {
  if (item.kind === "thread") {
    return scope === "chats" ? "chats" : "recent-chats";
  }
  if (item.category === "setting") return "settings";
  if (scope === "chats" && item.category === "chat-create") return "new-chat";
  if (scope === "actions") {
    return item.category === "thread-action" ? "this-chat" : "workspace";
  }
  return "actions";
}

export function nextCommandPaletteScope(
  current: CommandPaletteScope,
  direction: 1 | -1 = 1,
): CommandPaletteScope {
  const index = COMMAND_PALETTE_SCOPES.indexOf(current);
  return COMMAND_PALETTE_SCOPES[
    (index + direction + COMMAND_PALETTE_SCOPES.length) % COMMAND_PALETTE_SCOPES.length
  ]!;
}

export type MobileCommandPaletteActionCategory =
  | "chat-create"
  | "action"
  | "thread-action"
  | "setting";

export interface MobileCommandPaletteItem {
  readonly key: string;
  readonly kind: "action" | "project" | "thread";
  /** Refines empty-query scope filtering without changing search ranking. */
  readonly category?: MobileCommandPaletteActionCategory;
  /** Hidden from empty-query browse tabs, still matched when typing a query. */
  readonly searchOnly?: boolean;
  readonly project?: EnvironmentProject;
  readonly title: string;
  readonly detail?: string;
  readonly searchTerms: ReadonlyArray<string>;
  /** Thread rows rank by match quality and use instead of by `searchTerms`. */
  readonly threadSearch?: ThreadSearchSubject;
  /** Listed last in its group, as the thread already open. */
  readonly secondary?: boolean;
  readonly run: () => void;
}

export interface MobileCommandPaletteResult extends MobileCommandPaletteItem {
  /** Listed because its messages match; the row shows the message snippet. */
  readonly fromMessages?: boolean;
  /** The message match listed among the threads, so it takes no "In messages" heading. */
  readonly leads?: boolean;
  /** Matched only by its project or environment name; the leading message match goes above it. */
  readonly contextOnly?: boolean;
  /** Title ranges the query matched, for highlighting. */
  readonly titleRanges?: ReadonlyArray<SearchRange>;
  /** Shown in place of the detail when the match is not in the title. */
  readonly matchHint?: SearchMatchHint;
}

const MOBILE_ALL_RECENT_CHAT_LIMIT = 3;
const MOBILE_ALL_CORE_ACTION_LIMIT = 4;
const MOBILE_ALL_SETTINGS_LIMIT = 1;
const MOBILE_CHATS_TAB_THREAD_LIMIT = 15;

/**
 * Shared command palette filtering for mobile clients. On an empty query it respects
 * the active scope pill (`All`, `Chats`, `Actions`, `Settings`) with recent chats first
 * on `All`. Typing searches across every category, including `searchOnly` commands.
 */
export function filterMobileCommandPaletteItems(
  items: ReadonlyArray<MobileCommandPaletteItem>,
  query: string,
  messageMatchKeys: ReadonlyArray<string>,
  now = 0,
  currentMessageMatches?: ReadonlyMap<string, { readonly quality?: number | undefined }>,
  /** The key of the message match that leads; see `leadFor`. */
  leadKey: string | null = null,
  scope: CommandPaletteScope = "all",
): MobileCommandPaletteResult[] {
  const actionsOnly = query.startsWith(">");
  const normalizedQuery = foldSearchQuery(actionsOnly ? query.slice(1) : query);
  const candidates = actionsOnly ? items.filter((item) => item.kind === "action") : items;

  if (!normalizedQuery) {
    if (actionsOnly) {
      return candidates.filter((item) => item.kind === "action" && !item.searchOnly);
    }
    const visibleActions = candidates.filter((item) => item.kind === "action" && !item.searchOnly);
    const visibleThreads = candidates.filter((item) => item.kind === "thread" && !item.secondary);
    switch (scope) {
      case "chats": {
        const chatCreate = visibleActions.filter((item) => item.category === "chat-create");
        return [...visibleThreads.slice(0, MOBILE_CHATS_TAB_THREAD_LIMIT), ...chatCreate];
      }
      case "actions": {
        const workspace = visibleActions.filter(
          (item) => item.category !== "setting" && item.category !== "thread-action",
        );
        const threadActions = visibleActions.filter((item) => item.category === "thread-action");
        return [...workspace, ...threadActions];
      }
      case "settings":
        return visibleActions.filter((item) => item.category === "setting");
      case "all": {
        const recentChats = visibleThreads.slice(0, MOBILE_ALL_RECENT_CHAT_LIMIT);
        const coreActions = visibleActions
          .filter((item) => item.category !== "setting" && item.category !== "thread-action")
          .slice(0, MOBILE_ALL_CORE_ACTION_LIMIT);
        const quickSettings = visibleActions
          .filter((item) => item.category === "setting")
          .slice(0, MOBILE_ALL_SETTINGS_LIMIT);
        return [...recentChats, ...coreActions, ...quickSettings];
      }
    }
  }

  // On equal match classes, groups keep this order, as on web.
  const kinds = ["action", "thread", "project"] as const;
  const groups = rankSearchGroups(
    kinds.map((kind) => ({ group: kind, items: candidates.filter((item) => item.kind === kind) })),
    (
      item,
      options,
    ):
      | (SearchTermsMatch & {
          explain?: () => SearchMatchHint | undefined;
          contextOnly?: boolean;
        })
      | null => {
      const match = item.threadSearch
        ? scoreThreadSearch(normalizedQuery, item.threadSearch, now, options)
        : scoreSearchTerms(normalizedQuery, [item.title, ...item.searchTerms], options);
      // The open thread, listed last, does not decide where its group sits.
      return match && item.secondary ? { ...match, groupQuality: 0 } : match;
    },
  );
  const threadsMatch = groups.some(({ group }) => group === "thread");
  const phraseKeys = new Set(
    !actionsOnly && currentMessageMatches
      ? messageMatchKeys.filter((key) =>
          isMessagePhraseMatch(currentMessageMatches.get(key)?.quality),
        )
      : [],
  );
  const wholeNames: MobileCommandPaletteResult[] = [];
  const ranked: MobileCommandPaletteResult[] = [];
  for (const { group, ranked: entries } of groups) {
    const limit =
      group === "thread"
        ? PALETTE_THREAD_LIMIT
        : threadsMatch && !actionsOnly
          ? PALETTE_SECONDARY_LIMIT
          : entries.length;
    let remaining = limit;
    for (const { item, match } of [...entries].sort(
      (left, right) => Number(left.item.secondary ?? false) - Number(right.item.secondary ?? false),
    )) {
      if (remaining === 0) break;
      const wholeName = !item.secondary && phraseKeys.size > 0 && isWholeNameMatch(match.quality);
      if (!wholeName && phraseKeys.has(item.key)) continue;
      const matchHint = match.explain?.();
      const result = {
        ...item,
        titleRanges: match.ranges,
        ...(matchHint ? { matchHint } : {}),
        ...(match.contextOnly ? { contextOnly: true } : {}),
      };
      (wholeName ? wholeNames : ranked).push(result);
      remaining -= 1;
    }
  }
  if (actionsOnly || messageMatchKeys.length === 0) return ranked;

  const listed = new Set([...wholeNames, ...ranked].map((item) => item.key));
  const threadByKey = new Map(
    items.filter((item) => item.kind === "thread").map((item) => [item.key, item]),
  );
  // `messageMatchKeys` arrive cut to what the palette shows; see `nextShownOrder`.
  const phrases: MobileCommandPaletteResult[] = [];
  const fromMessages: MobileCommandPaletteResult[] = [];
  for (const key of messageMatchKeys) {
    const item = threadByKey.get(key);
    if (item && !listed.has(key)) {
      (phraseKeys.has(key) ? phrases : fromMessages).push({ ...item, fromMessages: true });
    }
  }
  const lead = ranked.some((item) => item.contextOnly)
    ? fromMessages.find((item) => item.key === leadKey)
    : undefined;
  if (lead === undefined) return [...wholeNames, ...phrases, ...ranked, ...fromMessages];
  return [
    ...wholeNames,
    ...phrases,
    ...insertLead(ranked, { ...lead, leads: true }, (item) => item.contextOnly === true),
    ...fromMessages.filter((item) => item !== lead),
  ];
}

export function nextPaletteIndex(index: number, direction: -1 | 1, count: number): number {
  return count === 0 ? 0 : (index + direction + count) % count;
}
