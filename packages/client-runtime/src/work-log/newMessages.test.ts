import { describe, expect, it } from "@effect/vitest";

import { arrivedRows, createReadLedger, followChatVisit, openChatVisit } from "./newMessages.ts";

const at = (minute: number) => `2026-01-01T10:${String(minute).padStart(2, "0")}:00.000Z`;
const agent = (id: string, minute: number) => ({
  id,
  kind: "message",
  createdAt: at(minute),
  message: { role: "assistant" },
});
const user = (id: string, minute: number, createdBy = "user") => ({
  id,
  kind: "message",
  createdAt: at(minute),
  message: { role: "user", createdBy },
});
const typing = { id: "live", kind: "chat-presence", createdAt: null };

const open = (lastVisitedAt: string | null, updatedAt: string, readAt: string | null = null) =>
  openChatVisit({ threadKey: "t", viewed: true, readAt, lastVisitedAt, updatedAt });

describe("followChatVisit", () => {
  it("marks what came since the last visit, and nothing that arrives while the chat is watched", () => {
    const rows = [user("u", 1), agent("a", 2), agent("b", 5), agent("c", 6), typing];
    const visit = open(at(3), at(6));
    expect(followChatVisit(visit, true, rows).startIndex).toBe(2);
    expect(followChatVisit(open(at(6), at(6)), true, rows).startIndex).toBe(-1);
    // Read here already, although the server has not heard of it yet.
    expect(followChatVisit(open(at(3), at(6), at(6)), true, rows).startIndex).toBe(-1);
    expect(followChatVisit(open(at(5), at(5)), true, rows).startIndex).toBe(-1);
  });

  it("ends the line once the user writes back, but not when an agent does", () => {
    const seen = [agent("a", 2), agent("b", 5)];
    const visit = open(at(3), at(6));
    expect(followChatVisit(visit, true, [...seen, user("u", 6)]).startIndex).toBe(-1);
    expect(followChatVisit(visit, true, [...seen, user("u", 6, "agent")]).startIndex).toBe(1);
  });

  it("keeps the line for what arrived while the user looked away", () => {
    const before = [user("u", 1), agent("a", 2)];
    const left = followChatVisit(open(at(2), at(2)), false, before).visit;
    const after = [...before, agent("b", 4)];
    expect(followChatVisit(left, false, after).startIndex).toBe(2);
    const back = followChatVisit(left, true, after);
    expect(back.startIndex).toBe(2);
    const later = [...after, agent("c", 5)];
    expect(followChatVisit(back.visit, true, later)).toEqual({ visit: back.visit, startIndex: 2 });
    // What the agent wrote reaches a suspended client only after the user is back.
    const early = followChatVisit(left, true, before, false);
    expect(followChatVisit(early.visit, true, after, true).startIndex).toBe(2);
    // Looking away and back with nothing new keeps the line where it was.
    const away = followChatVisit(back.visit, false, later).visit;
    expect(followChatVisit(away, true, later).startIndex).toBe(2);
  });
});

describe("createReadLedger", () => {
  it("counts agent messages below what was read and never forgets progress", () => {
    const ledger = createReadLedger();
    const rows = [agent("a", 1), user("u", 2), agent("b", 3), agent("c", 4)];
    expect(ledger.read("t", rows, 1)).toBe(2);
    expect(ledger.read("t", rows, 3)).toBe(1);
    expect(ledger.read("t", rows, 1)).toBe(1);
    expect(ledger.readAt("t")).toBe(at(3));
  });
});

describe("arrivedRows", () => {
  const ids = (previous: ReadonlyArray<object>, rows: ReadonlyArray<object>) =>
    arrivedRows(
      previous as ReadonlyArray<typeof typing>,
      rows as ReadonlyArray<typeof typing>,
      (row) => row.id,
    ).map((row) => row.id);

  it("names what joined the end, also in front of the typing row", () => {
    expect(ids([agent("a", 1), typing], [agent("a", 1), agent("b", 2), typing])).toEqual(["b"]);
    expect(ids([agent("a", 1)], [agent("a", 1), agent("b", 2), typing])).toEqual(["b", "live"]);
  });

  it("stays quiet when a chat opens or history loads above", () => {
    expect(ids([], [agent("a", 1)])).toEqual([]);
    expect(ids([agent("b", 2), typing], [agent("a", 1), agent("b", 2), typing])).toEqual([]);
    expect(ids([agent("a", 1)], [agent("x", 1), agent("y", 2)])).toEqual([]);
  });
});
