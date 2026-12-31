import type { SidebarChatFilters } from "@novnski/contracts/settings";
import { msg } from "gt-i18n";
import { scopedThreadKey, scopeThreadRef } from "../environment/scoped.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { isThreadWorking } from "./threadInbox.ts";
import { hasUnseenCompletion, isMarkedUnread, resolveThreadRequest } from "./threadStatus.ts";

export const CHAT_VIEWS = [
  { id: "all", label: msg("All") },
  { id: "needs", label: msg("Needs you") },
  { id: "projects", label: msg("Projects") },
] as const;

export const PRIORITY_CHOICES = [
  { id: "questions", label: msg("Questions") },
  { id: "approvals", label: msg("Approvals") },
  { id: "unread", label: msg("Unread replies") },
  { id: "working", label: msg("Working") },
] as const;

export const CHAT_HEADINGS = {
  priority: msg("Priority"),
  recent: msg("Recent"),
};

type Priority = SidebarChatFilters["priority"][number];
export type ChatHeading = keyof typeof CHAT_HEADINGS;

export function togglePriority(filters: SidebarChatFilters, key: Priority): SidebarChatFilters {
  const priority = filters.priority.includes(key)
    ? filters.priority.filter((item) => item !== key)
    : [...filters.priority, key];
  return priority.length > 0 ? { ...filters, priority } : filters;
}

interface ChatPriorityOptions {
  readonly localVisits?: Readonly<Record<string, string>> | undefined;
  /** Bridges the moment between a run and its continuation; see `createInboxReturnTracker`. */
  readonly isWorking?: ((thread: EnvironmentThreadShell) => boolean) | undefined;
}

const chatKey = (thread: EnvironmentThreadShell) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

function chatPriority(
  thread: EnvironmentThreadShell,
  { localVisits, isWorking = isThreadWorking }: ChatPriorityOptions,
): Priority | null {
  const request = resolveThreadRequest(thread);
  if (request === "approval") return "approvals";
  const working = isWorking(thread);
  if (
    request ||
    (thread.interactionMode === "plan" && thread.hasActionableProposedPlan && !working)
  )
    return "questions";
  if (working) return "working";
  const visited =
    thread.lastVisitedAt === undefined && localVisits
      ? { ...thread, lastVisitedAt: localVisits[chatKey(thread)] }
      : thread;
  return hasUnseenCompletion(visited) ? "unread" : null;
}

/** The open chat and the group it was in when it opened. */
export interface HeldChat {
  readonly key: string;
  readonly kind: Priority | null;
}

/**
 * Reading a chat, answering it or watching it finish changes its group. The open chat keeps the
 * place it was opened from, so the row never leaves from under the pointer; it moves once another
 * chat opens. Returns `held` itself while nothing changed.
 */
export function holdOpenChat(
  held: HeldChat | null,
  openKey: string | null,
  threads: readonly EnvironmentThreadShell[],
  options: ChatPriorityOptions = {},
): HeldChat | null {
  if (openKey === null) return null;
  if (held?.key === openKey) return held;
  const thread = threads.find((candidate) => chatKey(candidate) === openKey);
  return thread ? { key: openKey, kind: chatPriority(thread, options) } : null;
}

export function sidebarChats(
  input: ChatPriorityOptions & {
    readonly filters: SidebarChatFilters;
    readonly active: readonly EnvironmentThreadShell[];
    readonly pinned: readonly EnvironmentThreadShell[];
    readonly held?: HeldChat | null | undefined;
    /** Whether the user is looking at the held chat, whose result then counts as read. */
    readonly heldIsViewed?: boolean | undefined;
  },
) {
  const { filters, active, pinned, held, heldIsViewed = true } = input;
  const needs = filters.view === "needs";
  const buckets: Record<Priority, EnvironmentThreadShell[]> = {
    questions: [],
    approvals: [],
    unread: [],
    working: [],
  };
  const recent: EnvironmentThreadShell[] = [];
  const headings = new Map<EnvironmentThreadShell, ChatHeading>();
  let count = 0;
  function collect(threads: readonly EnvironmentThreadShell[], isPinned: boolean) {
    for (const thread of threads) {
      const isHeld = held != null && chatKey(thread) === held.key;
      const current = chatPriority(thread, input);
      const seen = current === "unread" && isHeld && heldIsViewed && !isMarkedUnread(thread);
      const needsUser = current !== null && current !== "working" && !seen;
      if (needsUser) count++;
      if (filters.view === "projects" || (isPinned && !needs)) continue;
      if (needs) {
        const heldKind = isHeld && held.kind !== "working" ? held.kind : null;
        const kind = heldKind ?? (needsUser ? current : null);
        if (kind !== null) buckets[kind].push(thread);
        continue;
      }
      const kind = isHeld ? held.kind : current;
      if (kind && filters.priority.includes(kind)) buckets[kind].push(thread);
      else recent.push(thread);
    }
  }
  collect(pinned, true);
  collect(active, false);
  const priority = PRIORITY_CHOICES.flatMap(({ id }) => buckets[id]);
  if (filters.view === "all" && priority[0]) headings.set(priority[0], "priority");
  if (filters.view === "all" && recent[0]) headings.set(recent[0], "recent");
  return {
    count,
    priorityCount: priority.length,
    headings,
    pinned: needs ? [] : pinned,
    active: filters.view === "projects" ? active : [...priority, ...recent],
  };
}
