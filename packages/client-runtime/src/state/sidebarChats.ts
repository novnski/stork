import type { SidebarChatFilters } from "@novnski/contracts/settings";
import { msg } from "gt-i18n";
import { scopedThreadKey, scopeThreadRef } from "../environment/scoped.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { isThreadWorking } from "./threadInbox.ts";
import { hasUnseenCompletion, resolveThreadRequest } from "./threadStatus.ts";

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
  viewed: msg("Just viewed"),
};

type Priority = SidebarChatFilters["priority"][number];
export type ChatHeading = keyof typeof CHAT_HEADINGS;

export function togglePriority(filters: SidebarChatFilters, key: Priority): SidebarChatFilters {
  const priority = filters.priority.includes(key)
    ? filters.priority.filter((item) => item !== key)
    : [...filters.priority, key];
  return priority.length > 0 ? { ...filters, priority } : filters;
}

function chatPriority(
  thread: EnvironmentThreadShell,
  localVisits?: Readonly<Record<string, string>>,
): Priority | null {
  const request = resolveThreadRequest(thread);
  if (request === "approval") return "approvals";
  if (
    request ||
    (thread.interactionMode === "plan" &&
      thread.hasActionableProposedPlan &&
      !isThreadWorking(thread))
  )
    return "questions";
  if (isThreadWorking(thread)) return "working";
  const visited =
    thread.lastVisitedAt === undefined && localVisits
      ? {
          ...thread,
          lastVisitedAt:
            localVisits[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
        }
      : thread;
  return hasUnseenCompletion(visited) ? "unread" : null;
}

export function sidebarChats(input: {
  readonly filters: SidebarChatFilters;
  readonly active: readonly EnvironmentThreadShell[];
  readonly pinned: readonly EnvironmentThreadShell[];
  readonly localVisits?: Readonly<Record<string, string>>;
  readonly viewedKey?: string | null;
}) {
  const { filters, active, pinned, localVisits, viewedKey } = input;
  const needs = filters.view === "needs";
  const buckets: Record<Priority, EnvironmentThreadShell[]> = {
    questions: [],
    approvals: [],
    unread: [],
    working: [],
  };
  const recent: EnvironmentThreadShell[] = [];
  const viewed: EnvironmentThreadShell[] = [];
  const headings = new Map<EnvironmentThreadShell, ChatHeading>();
  let count = 0;
  function collect(threads: readonly EnvironmentThreadShell[], isPinned: boolean) {
    for (const thread of threads) {
      const kind = chatPriority(thread, localVisits);
      const needsUser = kind !== null && kind !== "working";
      if (needsUser) count++;
      if (filters.view === "projects" || (isPinned && !needs)) continue;
      if (needs && !needsUser) {
        if (
          viewedKey &&
          scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)) === viewedKey
        )
          viewed.push(thread);
      } else if (kind && (needs || filters.priority.includes(kind))) {
        buckets[kind].push(thread);
      } else {
        recent.push(thread);
      }
    }
  }
  collect(pinned, true);
  collect(active, false);
  const priority = PRIORITY_CHOICES.flatMap(({ id }) => buckets[id]);
  if (filters.view === "all" && priority[0]) headings.set(priority[0], "priority");
  if (filters.view === "all" && recent[0]) headings.set(recent[0], "recent");
  if (viewed[0]) headings.set(viewed[0], "viewed");
  return {
    count,
    priorityCount: priority.length,
    headings,
    pinned: needs ? [] : pinned,
    active: filters.view === "projects" ? active : [...priority, ...recent, ...viewed],
  };
}
