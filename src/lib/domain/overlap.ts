import type { CellRect } from "@/lib/domain/geometry";
import { rectsOverlap } from "@/lib/domain/geometry";

export function findOverlaps<T extends CellRect>(
  candidate: CellRect,
  occupied: T[],
): T[] {
  return occupied.filter((rect) => rectsOverlap(candidate, rect));
}

export function hasOverlap(candidate: CellRect, occupied: CellRect[]): boolean {
  return occupied.some((rect) => rectsOverlap(candidate, rect));
}

export function buildOccupancyGrid(
  occupied: CellRect[],
  gridWidth: number,
  gridHeight: number,
): Uint8Array {
  const grid = new Uint8Array(gridWidth * gridHeight);
  for (const rect of occupied) {
    const xEnd = Math.min(gridWidth, rect.x + rect.width);
    const yEnd = Math.min(gridHeight, rect.y + rect.height);
    for (let y = Math.max(0, rect.y); y < yEnd; y += 1) {
      const row = y * gridWidth;
      for (let x = Math.max(0, rect.x); x < xEnd; x += 1) {
        grid[row + x] = 1;
      }
    }
  }
  return grid;
}

export function selectionHitsOccupied(
  rect: CellRect,
  grid: Uint8Array,
  gridWidth: number,
  gridHeight: number,
): boolean {
  const xEnd = Math.min(gridWidth, rect.x + rect.width);
  const yEnd = Math.min(gridHeight, rect.y + rect.height);
  for (let y = Math.max(0, rect.y); y < yEnd; y += 1) {
    const row = y * gridWidth;
    for (let x = Math.max(0, rect.x); x < xEnd; x += 1) {
      if (grid[row + x] === 1) return true;
    }
  }
  return false;
}
