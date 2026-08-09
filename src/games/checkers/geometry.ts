import type { Position } from '../../core/game/types';

export type CheckersCoord = string;

export const AXIAL_DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const;

function coordKey(q: number, r: number): CheckersCoord {
  return `${q},${r}`;
}

function generateCoords(): readonly CheckersCoord[] {
  const coords: CheckersCoord[] = [];
  for (let r = -8; r <= 8; r += 1) {
    const qMin = r < -4 ? -r - 4 : r <= 0 ? -4 : r <= 4 ? -4 - r : -4;
    const qMax = r < -4 ? 4 : r <= 0 ? 4 - r : r <= 4 ? 4 : 4 - r;
    for (let q = qMin; q <= qMax; q += 1) coords.push(coordKey(q, r));
  }
  return coords;
}

export const CHECKERS_COORDS = generateCoords();
const PLAYABLE = new Set(CHECKERS_COORDS);

export const TOP_CAMP = CHECKERS_COORDS.filter((coord) => parseCoord(coord).r <= -5);
export const BOTTOM_CAMP = CHECKERS_COORDS.filter((coord) => parseCoord(coord).r >= 5);

export function parseCoord(coord: CheckersCoord): { readonly q: number; readonly r: number } {
  if (!/^-?\d+,-?\d+$/.test(coord)) throw new Error('Invalid Chinese checkers coordinate');
  const [q, r] = coord.split(',').map(Number);
  if (!Number.isInteger(q) || !Number.isInteger(r)) {
    throw new Error('Invalid Chinese checkers coordinate');
  }
  return { q, r };
}

export function isPlayableCoord(coord: CheckersCoord): boolean {
  return PLAYABLE.has(coord);
}

export function offsetCoord(
  coord: CheckersCoord,
  qDelta: number,
  rDelta: number,
  distance = 1,
): CheckersCoord {
  const { q, r } = parseCoord(coord);
  return coordKey(q + qDelta * distance, r + rDelta * distance);
}

export function axialDistance(a: CheckersCoord, b: CheckersCoord): number {
  const first = parseCoord(a);
  const second = parseCoord(b);
  const qDelta = first.q - second.q;
  const rDelta = first.r - second.r;
  return Math.max(Math.abs(qDelta), Math.abs(rDelta), Math.abs(qDelta + rDelta));
}

export function toScreenPosition(coord: CheckersCoord): Position {
  if (!isPlayableCoord(coord)) throw new Error('Invalid Chinese checkers coordinate');
  const { q, r } = parseCoord(coord);
  return { row: r + 8, col: (2 * q) + r + 12 };
}
