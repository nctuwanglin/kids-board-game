import type { GameRules, Player } from '../../core/game/types';

// Five centered rows (5, 4, 3, 2, 1); x is doubled so every coordinate is integral.
export const GRAPES = Array.from({ length: 5 }, (_, row) => (
  Array.from({ length: 5 - row }, (_, col) => ({ row, col, x: row + col * 2 }))
)).flat();
export type GrapeState = { remaining: number[]; turn: Player };
export type GrapeMove = { take: number[] };
const other = (player: Player): Player => player === 'first' ? 'second' : 'first';

// Adjacent positions on a straight horizontal, vertical, or diagonal line.
const lines: number[][] = [];
for (let start = 0; start < GRAPES.length; start += 1) {
  lines.push([start]);
  for (const [dx, dy] of [[2, 0], [1, 1], [-1, 1], [0, 2]]) {
    const path = [start];
    for (let step = 1; step < 3; step += 1) {
      const next = GRAPES.findIndex(p => p.x === GRAPES[start].x + dx * step
        && p.row === GRAPES[start].row + dy * step);
      if (next < 0) break;
      path.push(next);
      lines.push([...path].sort((a, b) => a - b));
    }
  }
}

export function isGrapeMove(value: unknown): value is GrapeMove {
  if (!value || typeof value !== 'object' || !('take' in value)) return false;
  return Array.isArray(value.take) && value.take.length >= 1 && value.take.length <= 3
    && value.take.every(n => Number.isInteger(n) && n >= 0 && n < 15)
    && new Set(value.take).size === value.take.length;
}

export const grapeRules: GameRules<GrapeState, GrapeMove> = {
  id: 'grape',
  initialState: () => ({ remaining: GRAPES.map((_, i) => i), turn: 'first' }),
  currentPlayer: state => state.turn,
  legalMoves: state => lines.filter(line => line.every(i => state.remaining.includes(i)))
    .map(take => ({ take: [...take] })),
  isSameMove: (a, b) => a.take.length === b.take.length && a.take.every(i => b.take.includes(i)),
  applyMove: (state, move) => {
    if (!isGrapeMove(move) || !grapeRules.legalMoves(state)
      .some(legal => grapeRules.isSameMove(legal, move))) throw new Error('Illegal grape move');
    return { remaining: state.remaining.filter(i => !move.take.includes(i)), turn: other(state.turn) };
  },
  // The player who just took the final grape loses; the next player wins.
  result: state => state.remaining.length ? { status: 'playing' } : { status: 'win', winner: state.turn },
  serialize: state => ({ remaining: [...state.remaining], turn: state.turn }),
  deserialize: value => {
    if (!value || typeof value !== 'object' || !('remaining' in value) || !('turn' in value)
      || !Array.isArray(value.remaining) || value.remaining.length > 15
      || !value.remaining.every(i => Number.isInteger(i) && i >= 0 && i < 15)
      || new Set(value.remaining).size !== value.remaining.length
      || (value.turn !== 'first' && value.turn !== 'second')) throw new Error('Invalid grape state');
    return { remaining: [...value.remaining].sort((a, b) => a - b), turn: value.turn };
  },
  playerAt: () => undefined,
};

export function evaluateGrape(state: GrapeState, perspective: Player): number {
  const result = grapeRules.result(state);
  if (result.status === 'win') return result.winner === perspective ? 10000 : -10000;
  // Keep practice gentle; the shared search looks farther ahead at higher levels.
  const score = state.remaining.length === 1 ? -100 : 0;
  return state.turn === perspective ? score : -score;
}
