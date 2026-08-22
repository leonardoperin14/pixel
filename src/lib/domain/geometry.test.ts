import { describe, expect, it } from "vitest";

import { normalizeSquareSelection, validateCellRect } from "@/lib/domain/geometry";
import { hasOverlap } from "@/lib/domain/overlap";

describe("mural geometry", () => {
  it("accepts the 10x10 pixel commercial minimum", () => {
    expect(validateCellRect({ x: 0, y: 0, width: 1, height: 1 })).toBeNull();
  });

  it("rejects rectangles outside the 100x100 cell grid", () => {
    expect(validateCellRect({ x: 99, y: 0, width: 2, height: 2 })?.code).toBe("out_of_bounds");
  });

  it("requires a square commercial area", () => {
    expect(validateCellRect({ x: 0, y: 0, width: 2, height: 3 })?.code).toBe("not_square");
  });

  it("rejects a reservation large enough to monopolize the mural", () => {
    expect(validateCellRect({ x: 0, y: 0, width: 21, height: 21 })?.code).toBe("too_large");
    expect(validateCellRect({ x: 0, y: 0, width: 20, height: 20 })).toBeNull();
  });

  it("normalizes a drag into a square", () => {
    expect(normalizeSquareSelection(10, 20, 14, 22)).toEqual({ x: 10, y: 20, width: 5, height: 5 });
  });

  it("detects overlap while allowing adjacent rectangles", () => {
    const occupied = [{ x: 2, y: 2, width: 4, height: 4 }];
    expect(hasOverlap({ x: 5, y: 2, width: 2, height: 2 }, occupied)).toBe(true);
    expect(hasOverlap({ x: 6, y: 2, width: 2, height: 2 }, occupied)).toBe(false);
  });
});
