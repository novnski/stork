import { describe, expect, it } from "@effect/vitest";

import { readingPosition } from "./chatRows.logic.ts";

describe("readingPosition", () => {
  const frames: Record<string, { y: number; height: number }> = {
    a: { y: -200, height: 300 },
    b: { y: 100, height: 400 },
    c: { y: 500, height: 200 },
  };
  const frameOf = (key: string) => frames[key] ?? null;

  it("stops at the last row that reaches above the composer", () => {
    expect(readingPosition(["a", "b", "c"], frameOf, 480)).toEqual({ end: 2, below: 220 });
    expect(readingPosition(["a", "b", "c"], frameOf, 712)).toEqual({ end: 3, below: -12 });
  });

  it("does not take a cell the list put aside for a row on screen", () => {
    const withSpare = (key: string) => (key === "d" ? { y: 0, height: 60 } : frameOf(key));
    expect(readingPosition(["a", "b", "c", "d"], withSpare, 480)).toEqual({
      end: 2,
      below: Infinity,
    });
  });
});
