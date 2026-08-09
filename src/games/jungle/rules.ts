import type { GameRules, Player, Position } from '../../core/game/types';

export const JUNGLE_ROWS = 9;
export const JUNGLE_COLS = 7;

export type Animal = 'rat' | 'cat' | 'dog' | 'wolf' | 'leopard' | 'tiger' | 'lion' | 'elephant';
export type JunglePiece = { readonly animal: Animal; readonly player: Player };
export type JungleTerrain =
  | { readonly kind: 'land' }
  | { readonly kind: 'water' }
  | { readonly kind: 'trap'; readonly owner: Player }
  | { readonly kind: 'den'; readonly owner: Player };
export type JungleMove = { readonly from: Position; readonly to: Position };
export type JunglePlacement = JunglePiece & Position;

export interface JungleState {
  readonly pieces: readonly (readonly (JunglePiece | null)[])[];
  readonly terrain: readonly (readonly JungleTerrain[])[];
  readonly turn: Player;
}

const ANIMALS: readonly Animal[] = ['rat', 'cat', 'dog', 'wolf', 'leopard', 'tiger', 'lion', 'elephant'];
const RANK: Readonly<Record<Animal, number>> = {
  rat: 1, cat: 2, dog: 3, wolf: 4, leopard: 5, tiger: 6, lion: 7, elephant: 8,
};
const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

const OFFICIAL_PLACEMENTS: readonly JunglePlacement[] = [
  { animal: 'lion', player: 'second', row: 0, col: 0 },
  { animal: 'tiger', player: 'second', row: 0, col: 6 },
  { animal: 'dog', player: 'second', row: 1, col: 1 },
  { animal: 'cat', player: 'second', row: 1, col: 5 },
  { animal: 'rat', player: 'second', row: 2, col: 0 },
  { animal: 'leopard', player: 'second', row: 2, col: 2 },
  { animal: 'wolf', player: 'second', row: 2, col: 4 },
  { animal: 'elephant', player: 'second', row: 2, col: 6 },
  { animal: 'elephant', player: 'first', row: 6, col: 0 },
  { animal: 'wolf', player: 'first', row: 6, col: 2 },
  { animal: 'leopard', player: 'first', row: 6, col: 4 },
  { animal: 'rat', player: 'first', row: 6, col: 6 },
  { animal: 'cat', player: 'first', row: 7, col: 1 },
  { animal: 'dog', player: 'first', row: 7, col: 5 },
  { animal: 'tiger', player: 'first', row: 8, col: 0 },
  { animal: 'lion', player: 'first', row: 8, col: 6 },
];

function terrainAt(row: number, col: number): JungleTerrain {
  const isWater = row >= 3 && row <= 5 && ((col >= 1 && col <= 2) || (col >= 4 && col <= 5));
  if (isWater) return { kind: 'water' };
  if (row === 0 && col === 3) return { kind: 'den', owner: 'second' };
  if (row === 8 && col === 3) return { kind: 'den', owner: 'first' };
  if ((row === 0 && (col === 2 || col === 4)) || (row === 1 && col === 3)) {
    return { kind: 'trap', owner: 'second' };
  }
  if ((row === 8 && (col === 2 || col === 4)) || (row === 7 && col === 3)) {
    return { kind: 'trap', owner: 'first' };
  }
  return { kind: 'land' };
}

function createTerrain(): readonly (readonly JungleTerrain[])[] {
  return Array.from({ length: JUNGLE_ROWS }, (_, row) => (
    Array.from({ length: JUNGLE_COLS }, (_, col) => terrainAt(row, col))
  ));
}

function cloneTerrain(terrain: JungleState['terrain']): readonly (readonly JungleTerrain[])[] {
  return terrain.map((row) => row.map((cell) => ({ ...cell })));
}

function onBoard(position: Position): boolean {
  return position.row >= 0 && position.row < JUNGLE_ROWS
    && position.col >= 0 && position.col < JUNGLE_COLS;
}

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

export function createJungleState(
  placements: readonly JunglePlacement[] = OFFICIAL_PLACEMENTS,
  turn: Player = 'first',
): JungleState {
  if (turn !== 'first' && turn !== 'second') throw new Error('Invalid Jungle player');
  const pieces: (JunglePiece | null)[][] = Array.from(
    { length: JUNGLE_ROWS },
    () => Array.from({ length: JUNGLE_COLS }, () => null),
  );
  for (const placement of placements) {
    if (!onBoard(placement) || !ANIMALS.includes(placement.animal)
      || (placement.player !== 'first' && placement.player !== 'second')
      || pieces[placement.row][placement.col] !== null) {
      throw new Error('Invalid Jungle placement');
    }
    pieces[placement.row][placement.col] = { animal: placement.animal, player: placement.player };
  }
  return { pieces, terrain: createTerrain(), turn };
}

function samePosition(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col;
}

function isWater(state: JungleState, position: Position): boolean {
  return state.terrain[position.row][position.col].kind === 'water';
}

function jumpDestination(
  state: JungleState,
  from: Position,
  rowDelta: number,
  colDelta: number,
): Position | undefined {
  let row = from.row + rowDelta;
  let col = from.col + colDelta;
  if (!onBoard({ row, col }) || state.terrain[row][col].kind !== 'water') return undefined;
  while (onBoard({ row, col }) && state.terrain[row][col].kind === 'water') {
    if (state.pieces[row][col]?.animal === 'rat') return undefined;
    row += rowDelta;
    col += colDelta;
  }
  return onBoard({ row, col }) ? { row, col } : undefined;
}

function effectiveRank(state: JungleState, piece: JunglePiece, position: Position): number {
  const terrain = state.terrain[position.row][position.col];
  return terrain.kind === 'trap' && terrain.owner !== piece.player ? 0 : RANK[piece.animal];
}

function canCapture(state: JungleState, from: Position, to: Position): boolean {
  const attacker = state.pieces[from.row][from.col];
  const target = state.pieces[to.row][to.col];
  if (!attacker || !target || attacker.player === target.player) return target === null;

  if (attacker.animal === 'rat' && isWater(state, from) !== isWater(state, to)) return false;
  const attackerRank = effectiveRank(state, attacker, from);
  const targetRank = effectiveRank(state, target, to);
  if (targetRank === 0) return true;
  if (attackerRank === 0) return false;
  if (attacker.animal === 'elephant' && target.animal === 'rat') return false;
  if (attacker.animal === 'rat' && target.animal === 'elephant') return true;
  return attackerRank >= targetRank;
}

function movesForPiece(state: JungleState, from: Position): readonly JungleMove[] {
  const piece = state.pieces[from.row][from.col];
  if (!piece || piece.player !== state.turn) return [];
  const moves: JungleMove[] = [];

  for (const [rowDelta, colDelta] of DIRECTIONS) {
    let to = { row: from.row + rowDelta, col: from.col + colDelta };
    if (!onBoard(to)) continue;
    const adjacentTerrain = state.terrain[to.row][to.col];
    if (adjacentTerrain.kind === 'water' && (piece.animal === 'lion' || piece.animal === 'tiger')) {
      const jump = jumpDestination(state, from, rowDelta, colDelta);
      if (!jump) continue;
      to = jump;
    } else if (adjacentTerrain.kind === 'water' && piece.animal !== 'rat') {
      continue;
    }

    const destinationTerrain = state.terrain[to.row][to.col];
    if (destinationTerrain.kind === 'den' && destinationTerrain.owner === piece.player) continue;
    const target = state.pieces[to.row][to.col];
    if (target === null || canCapture(state, from, to)) moves.push({ from: { ...from }, to });
  }
  return moves;
}

function rawLegalMoves(state: JungleState): readonly JungleMove[] {
  const moves: JungleMove[] = [];
  for (let row = 0; row < JUNGLE_ROWS; row += 1) {
    for (let col = 0; col < JUNGLE_COLS; col += 1) {
      moves.push(...movesForPiece(state, { row, col }));
    }
  }
  return moves;
}

function validateTerrain(value: unknown): value is JungleState['terrain'] {
  if (!Array.isArray(value) || value.length !== JUNGLE_ROWS) return false;
  return value.every((row, rowIndex) => Array.isArray(row) && row.length === JUNGLE_COLS
    && row.every((cell, colIndex) => {
      if (typeof cell !== 'object' || cell === null || Array.isArray(cell)) return false;
      const candidate = cell as { kind?: unknown; owner?: unknown };
      const expected = terrainAt(rowIndex, colIndex);
      if (candidate.kind !== expected.kind) return false;
      if (expected.kind === 'trap' || expected.kind === 'den') {
        return candidate.owner === expected.owner;
      }
      return candidate.owner === undefined;
    }));
}

function validatePieces(value: unknown): value is JungleState['pieces'] {
  return Array.isArray(value) && value.length === JUNGLE_ROWS
    && value.every((row) => Array.isArray(row) && row.length === JUNGLE_COLS
      && row.every((piece) => piece === null || (
        typeof piece === 'object' && !Array.isArray(piece)
        && piece !== null
        && 'animal' in piece && ANIMALS.includes(piece.animal as Animal)
        && 'player' in piece && (piece.player === 'first' || piece.player === 'second')
      )));
}

export function countJunglePieces(state: JungleState, player: Player): number {
  return state.pieces.flat().filter((piece) => piece?.player === player).length;
}

function jungleResult(state: JungleState): ReturnType<GameRules<JungleState, JungleMove>['result']> {
  for (let row = 0; row < JUNGLE_ROWS; row += 1) {
    for (let col = 0; col < JUNGLE_COLS; col += 1) {
      const terrain = state.terrain[row][col];
      const piece = state.pieces[row][col];
      if (terrain.kind === 'den' && piece && piece.player !== terrain.owner) {
        return { status: 'win', winner: piece.player };
      }
    }
  }
  const firstCount = countJunglePieces(state, 'first');
  const secondCount = countJunglePieces(state, 'second');
  if (firstCount === 0 && secondCount === 0) return { status: 'draw' };
  if (firstCount === 0) return { status: 'win', winner: 'second' };
  if (secondCount === 0) return { status: 'win', winner: 'first' };
  if (rawLegalMoves(state).length === 0) return { status: 'win', winner: other(state.turn) };
  return { status: 'playing' };
}

export const jungleRules: GameRules<JungleState, JungleMove> = {
  id: 'jungle',
  initialState: () => createJungleState(),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => jungleResult(state).status === 'playing' ? rawLegalMoves(state) : [],
  isSameMove: (a, b) => samePosition(a.from, b.from) && samePosition(a.to, b.to),
  applyMove: (state, move) => {
    if (!jungleRules.legalMoves(state).some((candidate) => jungleRules.isSameMove(candidate, move))) {
      throw new Error('Illegal move');
    }
    const rows = state.pieces.map((row) => [...row]);
    rows[move.to.row][move.to.col] = rows[move.from.row][move.from.col];
    rows[move.from.row][move.from.col] = null;
    return { pieces: rows, terrain: cloneTerrain(state.terrain), turn: other(state.turn) };
  },
  result: jungleResult,
  serialize: (state) => ({
    pieces: state.pieces.map((row) => row.map((piece) => piece ? { ...piece } : null)),
    terrain: cloneTerrain(state.terrain),
    turn: state.turn,
  }),
  deserialize: (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('Invalid Jungle state');
    }
    const candidate = value as { pieces?: unknown; terrain?: unknown; turn?: unknown };
    if (!validatePieces(candidate.pieces) || !validateTerrain(candidate.terrain)
      || (candidate.turn !== 'first' && candidate.turn !== 'second')) {
      throw new Error('Invalid Jungle state');
    }
    return {
      pieces: candidate.pieces.map((row) => row.map((piece) => piece ? { ...piece } : null)),
      terrain: cloneTerrain(candidate.terrain),
      turn: candidate.turn,
    };
  },
  playerAt: (state, position) => onBoard(position)
    ? state.pieces[position.row][position.col]?.player
    : undefined,
};
