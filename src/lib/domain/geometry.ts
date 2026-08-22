import {
  GRID_HEIGHT,
  GRID_WIDTH,
  MIN_HEIGHT_CELLS,
  MIN_WIDTH_CELLS,
  MAX_RESERVATION_SIDE_CELLS,
  CELL_SIZE,
} from "@/lib/config/mural";

export type CellRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ValidationError = {
  code: string;
  message: string;
};

export function isInteger(value: number): boolean {
  return Number.isInteger(value);
}

export function areaCells(rect: CellRect): number {
  return rect.width * rect.height;
}

export function areaPixels(rect: CellRect): number {
  return areaCells(rect) * CELL_SIZE * CELL_SIZE;
}

export function rectsOverlap(a: CellRect, b: CellRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function containsRect(outer: CellRect, inner: CellRect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

export function clampRectToGrid(rect: CellRect): CellRect {
  const x = Math.max(0, Math.min(GRID_WIDTH, rect.x));
  const y = Math.max(0, Math.min(GRID_HEIGHT, rect.y));
  const maxW = GRID_WIDTH - x;
  const maxH = GRID_HEIGHT - y;
  return {
    x,
    y,
    width: Math.max(0, Math.min(maxW, rect.width)),
    height: Math.max(0, Math.min(maxH, rect.height)),
  };
}

export function normalizeSelection(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): CellRect {
  const x1 = Math.min(startX, endX);
  const y1 = Math.min(startY, endY);
  const x2 = Math.max(startX, endX);
  const y2 = Math.max(startY, endY);
  return {
    x: x1,
    y: y1,
    width: x2 - x1 + 1,
    height: y2 - y1 + 1,
  };
}

export function normalizeSquareSelection(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): CellRect {
  const directionX = endX >= startX ? 1 : -1;
  const directionY = endY >= startY ? 1 : -1;
  const requestedSize = Math.max(Math.abs(endX - startX), Math.abs(endY - startY)) + 1;
  const maxSizeX = directionX > 0 ? GRID_WIDTH - startX : startX + 1;
  const maxSizeY = directionY > 0 ? GRID_HEIGHT - startY : startY + 1;
  const size = Math.max(1, Math.min(requestedSize, maxSizeX, maxSizeY));

  return {
    x: directionX > 0 ? startX : startX - size + 1,
    y: directionY > 0 ? startY : startY - size + 1,
    width: size,
    height: size,
  };
}

export function validateCellRect(
  rect: CellRect,
  options?: {
    minWidth?: number;
    minHeight?: number;
    maxWidth?: number;
    maxHeight?: number;
  },
): ValidationError | null {
  const minW = options?.minWidth ?? MIN_WIDTH_CELLS;
  const minH = options?.minHeight ?? MIN_HEIGHT_CELLS;
  const maxW = options?.maxWidth ?? MAX_RESERVATION_SIDE_CELLS;
  const maxH = options?.maxHeight ?? MAX_RESERVATION_SIDE_CELLS;

  if (
    !isInteger(rect.x) ||
    !isInteger(rect.y) ||
    !isInteger(rect.width) ||
    !isInteger(rect.height)
  ) {
    return {
      code: "not_aligned",
      message: "A área precisa estar alinhada à grade de 10×10 pixels.",
    };
  }

  if (rect.width <= 0 || rect.height <= 0) {
    return { code: "empty", message: "Selecione uma área válida." };
  }

  if (rect.x < 0 || rect.y < 0) {
    return { code: "out_of_bounds", message: "A área sai do mural." };
  }

  if (rect.x + rect.width > GRID_WIDTH || rect.y + rect.height > GRID_HEIGHT) {
    return { code: "out_of_bounds", message: "A área sai do mural." };
  }

  if (rect.width !== rect.height) {
    return { code: "not_square", message: "A área precisa ser um quadrado." };
  }

  if (rect.width < minW || rect.height < minH) {
    return {
      code: "too_small",
      message: `Tamanho mínimo: ${minW * CELL_SIZE}×${minH * CELL_SIZE} pixels.`,
    };
  }

  if (rect.width > maxW || rect.height > maxH) {
    return {
      code: "too_large",
      message: `Tamanho mÃ¡ximo: ${maxW * CELL_SIZE}Ã—${maxH * CELL_SIZE} pixels.`,
    };
  }

  return null;
}

export function logicalPixelRect(rect: CellRect) {
  return {
    x: rect.x * CELL_SIZE,
    y: rect.y * CELL_SIZE,
    width: rect.width * CELL_SIZE,
    height: rect.height * CELL_SIZE,
  };
}
