import type { GameRules, Player, Position } from '../../core/game/types';

export type ReversiDisc = 'B' | 'W';
export type ReversiCell = ReversiDisc | '.';
export type ReversiMove = Position;

export interface ReversiState {
  readonly board: readonly string[];
  readonly turn: Player;
}

const SUPPORTED_BOARD_SIZES = new Set([4, 6, 8]);
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

const DISC_FOR_PLAYER: Readonly<Record<Player, ReversiDisc>> = {
  first: 'B',
  second: 'W',
};

const PLAYER_FOR_DISC: Readonly<Record<ReversiDisc, Player>> = {
  B: 'first',
  W: 'second',
};

function opponent(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function assertBoardRows(rows: readonly string[]): void {
  if (!SUPPORTED_BOARD_SIZES.has(rows.length)
    || rows.some((row) => row.length !== rows.length || !/^[BW.]+$/.test(row))) {
    throw new Error('Invalid Reversi board');
  }
}

export function reversiStateFromRows(rows: readonly string[], turn: Player): ReversiState {
  assertBoardRows(rows);
  return { board: [...rows], turn };
}

export function createReversiState(boardSize = 8): ReversiState {
  if (!SUPPORTED_BOARD_SIZES.has(boardSize)) {
    throw new Error(`Unsupported Reversi board size: ${boardSize}`);
  }

  const board = Array.from({ length: boardSize }, () => '.'.repeat(boardSize));
  const upper = boardSize / 2 - 1;
  const lower = boardSize / 2;
  const mutable = board.map((row) => row.split(''));
  mutable[upper][upper] = 'W';
  mutable[upper][lower] = 'B';
  mutable[lower][upper] = 'B';
  mutable[lower][lower] = 'W';

  return reversiStateFromRows(mutable.map((row) => row.join('')), 'first');
}

function isOnBoard(board: readonly string[], row: number, col: number): boolean {
  return row >= 0 && col >= 0 && row < board.length && col < board.length;
}

function flipsForMove(
  board: readonly string[],
  move: ReversiMove,
  player: Player,
): readonly ReversiMove[] {
  if (!isOnBoard(board, move.row, move.col) || board[move.row][move.col] !== '.') return [];

  const disc = DISC_FOR_PLAYER[player];
  const otherDisc = DISC_FOR_PLAYER[opponent(player)];
  const flips: ReversiMove[] = [];

  for (const [rowDelta, colDelta] of DIRECTIONS) {
    const candidates: ReversiMove[] = [];
    let row = move.row + rowDelta;
    let col = move.col + colDelta;

    while (isOnBoard(board, row, col) && board[row][col] === otherDisc) {
      candidates.push({ row, col });
      row += rowDelta;
      col += colDelta;
    }

    if (candidates.length > 0 && isOnBoard(board, row, col) && board[row][col] === disc) {
      flips.push(...candidates);
    }
  }

  return flips;
}

export function legalReversiMovesFor(state: ReversiState, player: Player): readonly ReversiMove[] {
  const moves: ReversiMove[] = [];
  for (let row = 0; row < state.board.length; row += 1) {
    for (let col = 0; col < state.board.length; col += 1) {
      const move = { row, col };
      if (flipsForMove(state.board, move, player).length > 0) moves.push(move);
    }
  }
  return moves;
}

export function countReversiDiscs(state: ReversiState): {
  first: number;
  second: number;
  empty: number;
} {
  let first = 0;
  let second = 0;
  let empty = 0;

  for (const row of state.board) {
    for (const cell of row) {
      if (cell === 'B') first += 1;
      else if (cell === 'W') second += 1;
      else empty += 1;
    }
  }

  return { first, second, empty };
}

export const reversiRules: GameRules<ReversiState, ReversiMove> = {
  id: 'reversi',
  initialState: () => createReversiState(8),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => legalReversiMovesFor(state, state.turn),
  isSameMove: (a, b) => a.row === b.row && a.col === b.col,
  applyMove: (state, move) => {
    const flips = flipsForMove(state.board, move, state.turn);
    if (flips.length === 0) throw new Error('Illegal move');

    const board = state.board.map((row) => row.split(''));
    const disc = DISC_FOR_PLAYER[state.turn];
    board[move.row][move.col] = disc;
    for (const position of flips) board[position.row][position.col] = disc;

    const movedState = reversiStateFromRows(board.map((row) => row.join('')), state.turn);
    const nextPlayer = opponent(state.turn);
    if (legalReversiMovesFor(movedState, nextPlayer).length > 0) {
      return { ...movedState, turn: nextPlayer };
    }
    return movedState;
  },
  result: (state) => {
    const firstCanMove = legalReversiMovesFor(state, 'first').length > 0;
    const secondCanMove = legalReversiMovesFor(state, 'second').length > 0;
    if (firstCanMove || secondCanMove) return { status: 'playing' };

    const counts = countReversiDiscs(state);
    if (counts.first === counts.second) return { status: 'draw' };
    return { status: 'win', winner: counts.first > counts.second ? 'first' : 'second' };
  },
  serialize: (state) => ({ board: [...state.board], turn: state.turn }),
  deserialize: (value) => {
    if (typeof value !== 'object' || value === null) throw new Error('Invalid Reversi state');
    const candidate = value as { board?: unknown; turn?: unknown };
    if (!Array.isArray(candidate.board)
      || !candidate.board.every((row): row is string => typeof row === 'string')
      || (candidate.turn !== 'first' && candidate.turn !== 'second')) {
      throw new Error('Invalid Reversi state');
    }
    return reversiStateFromRows(candidate.board, candidate.turn);
  },
  playerAt: (state, position) => {
    if (!isOnBoard(state.board, position.row, position.col)) return undefined;
    const cell = state.board[position.row][position.col] as ReversiCell;
    return cell === '.' ? undefined : PLAYER_FOR_DISC[cell];
  },
};
