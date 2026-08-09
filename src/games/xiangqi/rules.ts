import type { GameResult, GameRules, Player, Position } from '../../core/game/types';

export const XIANGQI_ROWS = 10;
export const XIANGQI_COLS = 9;

export type XiangqiPieceType =
  | 'general'
  | 'advisor'
  | 'elephant'
  | 'horse'
  | 'rook'
  | 'cannon'
  | 'soldier';

export interface XiangqiPlacement extends Position {
  readonly type: XiangqiPieceType;
  readonly player: Player;
}

export type XiangqiPiece = XiangqiPlacement;

export interface XiangqiMove {
  readonly from: Position;
  readonly to: Position;
}

export interface XiangqiState {
  readonly version: 1;
  readonly pieces: readonly XiangqiPiece[];
  readonly turn: Player;
  readonly winner?: Player;
}

const PIECE_TYPES: readonly XiangqiPieceType[] = [
  'general', 'advisor', 'elephant', 'horse', 'rook', 'cannon', 'soldier',
];
const MAX_PIECES: Readonly<Record<XiangqiPieceType, number>> = {
  general: 1,
  advisor: 2,
  elephant: 2,
  horse: 2,
  rook: 2,
  cannon: 2,
  soldier: 5,
};
const ORTHOGONAL = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const HORSE_STEPS = [
  [-2, -1, -1, 0], [-2, 1, -1, 0],
  [2, -1, 1, 0], [2, 1, 1, 0],
  [-1, -2, 0, -1], [1, -2, 0, -1],
  [-1, 2, 0, 1], [1, 2, 0, 1],
] as const;

const OFFICIAL_PLACEMENTS: readonly XiangqiPlacement[] = [
  { type: 'rook', player: 'second', row: 0, col: 0 },
  { type: 'horse', player: 'second', row: 0, col: 1 },
  { type: 'elephant', player: 'second', row: 0, col: 2 },
  { type: 'advisor', player: 'second', row: 0, col: 3 },
  { type: 'general', player: 'second', row: 0, col: 4 },
  { type: 'advisor', player: 'second', row: 0, col: 5 },
  { type: 'elephant', player: 'second', row: 0, col: 6 },
  { type: 'horse', player: 'second', row: 0, col: 7 },
  { type: 'rook', player: 'second', row: 0, col: 8 },
  { type: 'cannon', player: 'second', row: 2, col: 1 },
  { type: 'cannon', player: 'second', row: 2, col: 7 },
  ...[0, 2, 4, 6, 8].map((col) => (
    { type: 'soldier' as const, player: 'second' as const, row: 3, col }
  )),
  ...[0, 2, 4, 6, 8].map((col) => (
    { type: 'soldier' as const, player: 'first' as const, row: 6, col }
  )),
  { type: 'cannon', player: 'first', row: 7, col: 1 },
  { type: 'cannon', player: 'first', row: 7, col: 7 },
  { type: 'rook', player: 'first', row: 9, col: 0 },
  { type: 'horse', player: 'first', row: 9, col: 1 },
  { type: 'elephant', player: 'first', row: 9, col: 2 },
  { type: 'advisor', player: 'first', row: 9, col: 3 },
  { type: 'general', player: 'first', row: 9, col: 4 },
  { type: 'advisor', player: 'first', row: 9, col: 5 },
  { type: 'elephant', player: 'first', row: 9, col: 6 },
  { type: 'horse', player: 'first', row: 9, col: 7 },
  { type: 'rook', player: 'first', row: 9, col: 8 },
];

function invalidState(_cause?: unknown): Error {
  return new Error('Invalid Xiangqi state');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlayer(value: unknown): value is Player {
  return value === 'first' || value === 'second';
}

function isPieceType(value: unknown): value is XiangqiPieceType {
  return typeof value === 'string' && PIECE_TYPES.includes(value as XiangqiPieceType);
}

function onBoard(position: Position): boolean {
  return Number.isInteger(position.row) && Number.isInteger(position.col)
    && position.row >= 0 && position.row < XIANGQI_ROWS
    && position.col >= 0 && position.col < XIANGQI_COLS;
}

function palaceContains(player: Player, position: Position): boolean {
  const inRows = player === 'first'
    ? position.row >= 7 && position.row <= 9
    : position.row >= 0 && position.row <= 2;
  return inRows && position.col >= 3 && position.col <= 5;
}

function positionKey(position: Position): string {
  return `${position.row},${position.col}`;
}

const ADVISOR_POINTS: Readonly<Record<Player, ReadonlySet<string>>> = {
  first: new Set(['7,3', '7,5', '8,4', '9,3', '9,5']),
  second: new Set(['0,3', '0,5', '1,4', '2,3', '2,5']),
};
const ELEPHANT_POINTS: Readonly<Record<Player, ReadonlySet<string>>> = {
  first: new Set(['5,2', '5,6', '7,0', '7,4', '7,8', '9,2', '9,6']),
  second: new Set(['0,2', '0,6', '2,0', '2,4', '2,8', '4,2', '4,6']),
};

function soldierPositionIsReachable(piece: XiangqiPiece): boolean {
  if (piece.player === 'first') {
    if (piece.row > 6) return false;
    return piece.row <= 4 || piece.col % 2 === 0;
  }
  if (piece.row < 3) return false;
  return piece.row >= 5 || piece.col % 2 === 0;
}

function clonePiece(piece: XiangqiPiece): XiangqiPiece {
  return { type: piece.type, player: piece.player, row: piece.row, col: piece.col };
}

function readPiece(value: unknown): XiangqiPiece {
  if (!isRecord(value) || !isPieceType(value.type) || !isPlayer(value.player)
    || !Number.isInteger(value.row) || !Number.isInteger(value.col)) {
    throw invalidState();
  }
  const piece: XiangqiPiece = {
    type: value.type,
    player: value.player,
    row: value.row as number,
    col: value.col as number,
  };
  if (!onBoard(piece)) throw invalidState();
  return piece;
}

function validateMaterial(pieces: readonly XiangqiPiece[], player: Player): void {
  const side = pieces.filter((piece) => piece.player === player);
  if (side.length > 16) throw invalidState();
  for (const type of PIECE_TYPES) {
    if (side.filter((piece) => piece.type === type).length > MAX_PIECES[type]) {
      throw invalidState();
    }
  }
}

function readState(value: unknown): XiangqiState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.pieces)
    || !isPlayer(value.turn) || (value.winner !== undefined && !isPlayer(value.winner))) {
    throw invalidState();
  }
  const pieces = value.pieces.map(readPiece);
  const occupied = new Set<string>();
  for (const piece of pieces) {
    const key = positionKey(piece);
    if (occupied.has(key)) throw invalidState();
    occupied.add(key);
  }
  validateMaterial(pieces, 'first');
  validateMaterial(pieces, 'second');

  const generalCount = (player: Player) => pieces.filter((piece) => (
    piece.player === player && piece.type === 'general'
  )).length;
  const firstGenerals = generalCount('first');
  const secondGenerals = generalCount('second');
  if (value.winner === undefined) {
    if (firstGenerals !== 1 || secondGenerals !== 1) throw invalidState();
  } else if (value.winner === 'first') {
    if (firstGenerals !== 1 || secondGenerals !== 0) throw invalidState();
  } else if (firstGenerals !== 0 || secondGenerals !== 1) {
    throw invalidState();
  }

  if (value.winner !== undefined && value.turn !== other(value.winner)) throw invalidState();
  for (const piece of pieces) {
    if (piece.type === 'advisor' && !ADVISOR_POINTS[piece.player].has(positionKey(piece))) {
      throw invalidState();
    }
    if (piece.type === 'elephant' && !ELEPHANT_POINTS[piece.player].has(positionKey(piece))) {
      throw invalidState();
    }
    if (piece.type === 'soldier' && !soldierPositionIsReachable(piece)) throw invalidState();
    if (piece.type === 'general' && !palaceContains(piece.player, piece)) {
      const inOpponentPalace = palaceContains(other(piece.player), piece);
      if (value.winner !== piece.player || !inOpponentPalace) throw invalidState();
    }
  }

  return {
    version: 1,
    pieces: pieces.map(clonePiece),
    turn: value.turn,
    ...(value.winner === undefined ? {} : { winner: value.winner }),
  };
}

export function createXiangqiState(
  placements: readonly XiangqiPlacement[] = OFFICIAL_PLACEMENTS,
  turn: Player = 'first',
): XiangqiState {
  return readState({ version: 1, pieces: placements, turn });
}

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function pieceAt(pieces: readonly XiangqiPiece[], position: Position): XiangqiPiece | undefined {
  return pieces.find((piece) => piece.row === position.row && piece.col === position.col);
}

function canLand(pieces: readonly XiangqiPiece[], player: Player, to: Position): boolean {
  const target = pieceAt(pieces, to);
  return onBoard(to) && target?.player !== player;
}

function rayMoves(
  pieces: readonly XiangqiPiece[],
  piece: XiangqiPiece,
  cannon: boolean,
): XiangqiMove[] {
  const moves: XiangqiMove[] = [];
  for (const [rowDelta, colDelta] of ORTHOGONAL) {
    let row = piece.row + rowDelta;
    let col = piece.col + colDelta;
    let crossedScreen = false;
    while (onBoard({ row, col })) {
      const to = { row, col };
      const target = pieceAt(pieces, to);
      if (!cannon) {
        if (!target) moves.push({ from: { row: piece.row, col: piece.col }, to });
        else {
          if (target.player !== piece.player) {
            moves.push({ from: { row: piece.row, col: piece.col }, to });
          }
          break;
        }
      } else if (!crossedScreen) {
        if (!target) moves.push({ from: { row: piece.row, col: piece.col }, to });
        else crossedScreen = true;
      } else if (target) {
        if (target.player !== piece.player) {
          moves.push({ from: { row: piece.row, col: piece.col }, to });
        }
        break;
      }
      row += rowDelta;
      col += colDelta;
    }
  }
  return moves;
}

function pseudoMovesForPiece(
  pieces: readonly XiangqiPiece[],
  piece: XiangqiPiece,
): readonly XiangqiMove[] {
  const from = { row: piece.row, col: piece.col };
  if (piece.type === 'rook') return rayMoves(pieces, piece, false);
  if (piece.type === 'cannon') return rayMoves(pieces, piece, true);

  if (piece.type === 'horse') {
    return HORSE_STEPS.flatMap(([rowDelta, colDelta, legRowDelta, legColDelta]) => {
      const leg = { row: piece.row + legRowDelta, col: piece.col + legColDelta };
      const to = { row: piece.row + rowDelta, col: piece.col + colDelta };
      return pieceAt(pieces, leg) || !canLand(pieces, piece.player, to) ? [] : [{ from, to }];
    });
  }

  if (piece.type === 'elephant') {
    return [[-2, -2], [-2, 2], [2, -2], [2, 2]].flatMap(([rowDelta, colDelta]) => {
      const to = { row: piece.row + rowDelta, col: piece.col + colDelta };
      const eye = { row: piece.row + rowDelta / 2, col: piece.col + colDelta / 2 };
      const staysHome = piece.player === 'first' ? to.row >= 5 : to.row <= 4;
      return staysHome && !pieceAt(pieces, eye) && canLand(pieces, piece.player, to)
        ? [{ from, to }] : [];
    });
  }

  if (piece.type === 'advisor') {
    return [[-1, -1], [-1, 1], [1, -1], [1, 1]].flatMap(([rowDelta, colDelta]) => {
      const to = { row: piece.row + rowDelta, col: piece.col + colDelta };
      return palaceContains(piece.player, to) && canLand(pieces, piece.player, to)
        ? [{ from, to }] : [];
    });
  }

  if (piece.type === 'general') {
    const moves = ORTHOGONAL.flatMap(([rowDelta, colDelta]) => {
      const to = { row: piece.row + rowDelta, col: piece.col + colDelta };
      return palaceContains(piece.player, to) && canLand(pieces, piece.player, to)
        ? [{ from, to }] : [];
    });
    const enemyGeneral = pieces.find((candidate) => (
      candidate.type === 'general' && candidate.player !== piece.player
      && candidate.col === piece.col
    ));
    if (enemyGeneral) {
      const start = Math.min(piece.row, enemyGeneral.row) + 1;
      const end = Math.max(piece.row, enemyGeneral.row);
      const clear = pieces.every((candidate) => candidate.col !== piece.col
        || candidate.row <= Math.min(piece.row, enemyGeneral.row)
        || candidate.row >= Math.max(piece.row, enemyGeneral.row));
      if (start === end || clear) {
        moves.push({ from, to: { row: enemyGeneral.row, col: enemyGeneral.col } });
      }
    }
    return moves;
  }

  const forward = piece.player === 'first' ? -1 : 1;
  const deltas: readonly (readonly [number, number])[] = [[forward, 0]];
  const crossedRiver = piece.player === 'first' ? piece.row <= 4 : piece.row >= 5;
  const soldierDeltas = crossedRiver ? [...deltas, [0, -1] as const, [0, 1] as const] : deltas;
  return soldierDeltas.flatMap(([rowDelta, colDelta]) => {
    const to = { row: piece.row + rowDelta, col: piece.col + colDelta };
    return canLand(pieces, piece.player, to) ? [{ from, to }] : [];
  });
}

function movePieces(
  pieces: readonly XiangqiPiece[],
  move: XiangqiMove,
): { readonly pieces: readonly XiangqiPiece[]; readonly captured?: XiangqiPiece } {
  const moving = pieceAt(pieces, move.from);
  if (!moving) return { pieces: pieces.map(clonePiece) };
  const captured = pieceAt(pieces, move.to);
  return {
    pieces: pieces.flatMap((piece) => {
      if (piece === captured) return [];
      if (piece === moving) return [{ ...clonePiece(piece), row: move.to.row, col: move.to.col }];
      return [clonePiece(piece)];
    }),
    ...(captured ? { captured: clonePiece(captured) } : {}),
  };
}

/** Geometry-only attack probe. It never asks whether the attacking move exposes its own general. */
function rawGeneralAttacked(pieces: readonly XiangqiPiece[], player: Player): boolean {
  const general = pieces.find((piece) => piece.type === 'general' && piece.player === player);
  if (!general) return true;
  return pieces.some((piece) => piece.player !== player
    && pseudoMovesForPiece(pieces, piece).some(({ to }) => (
      to.row === general.row && to.col === general.col
    )));
}

/**
 * Validates one pseudo capture of a general without recursing into legal-move generation.
 * The candidate is a real attack only when applying it leaves the attacker's own general
 * present and outside every remaining defender piece's raw pseudo geometry.
 */
function attackKeepsOwnGeneralSafe(
  pieces: readonly XiangqiPiece[],
  attacker: Player,
  candidate: XiangqiMove,
): boolean {
  const moved = movePieces(pieces, candidate).pieces;
  const attackerGeneral = moved.find((piece) => (
    piece.type === 'general' && piece.player === attacker
  ));
  return attackerGeneral !== undefined && !rawGeneralAttacked(moved, attacker);
}

function generalAttacked(pieces: readonly XiangqiPiece[], player: Player): boolean {
  const general = pieces.find((piece) => piece.type === 'general' && piece.player === player);
  if (!general) return true;
  const attacker = other(player);
  return pieces
    .filter((piece) => piece.player === attacker)
    .flatMap((piece) => pseudoMovesForPiece(pieces, piece))
    .filter(({ to }) => to.row === general.row && to.col === general.col)
    .some((candidate) => attackKeepsOwnGeneralSafe(pieces, attacker, candidate));
}

function filteredLegalMoves(state: XiangqiState): readonly XiangqiMove[] {
  if (state.winner) return [];
  return state.pieces
    .filter((piece) => piece.player === state.turn)
    .flatMap((piece) => pseudoMovesForPiece(state.pieces, piece))
    .filter((candidate) => {
      const moved = movePieces(state.pieces, candidate);
      return !generalAttacked(moved.pieces, state.turn);
    });
}

function samePosition(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col;
}

export function xiangqiPieceAt(state: XiangqiState, position: Position): XiangqiPiece | undefined {
  const valid = readState(state);
  if (!onBoard(position)) return undefined;
  const piece = pieceAt(valid.pieces, position);
  return piece ? clonePiece(piece) : undefined;
}

export function xiangqiInCheck(state: XiangqiState, player: Player = state.turn): boolean {
  const valid = readState(state);
  if (!isPlayer(player)) throw invalidState();
  return generalAttacked(valid.pieces, player);
}

function resultFor(state: XiangqiState): GameResult {
  if (state.winner) return { status: 'win', winner: state.winner };
  if (filteredLegalMoves(state).length === 0) return { status: 'win', winner: other(state.turn) };
  return { status: 'playing' };
}

export const xiangqiRules: GameRules<XiangqiState, XiangqiMove> = {
  id: 'xiangqi',
  initialState: () => createXiangqiState(),
  currentPlayer: (state) => readState(state).turn,
  legalMoves: (state) => filteredLegalMoves(readState(state)),
  isSameMove: (a, b) => samePosition(a.from, b.from) && samePosition(a.to, b.to),
  applyMove: (state, move) => {
    const valid = readState(state);
    const legal = filteredLegalMoves(valid).find((candidate) => (
      xiangqiRules.isSameMove(candidate, move)
    ));
    if (!legal) throw new Error('Illegal Xiangqi move');
    const moved = movePieces(valid.pieces, legal);
    return readState({
      version: 1,
      pieces: moved.pieces,
      turn: other(valid.turn),
      ...(moved.captured?.type === 'general' ? { winner: valid.turn } : {}),
    });
  },
  result: (state) => resultFor(readState(state)),
  serialize: (state) => {
    const valid = readState(state);
    return {
      version: 1,
      pieces: valid.pieces.map(clonePiece),
      turn: valid.turn,
      ...(valid.winner ? { winner: valid.winner } : {}),
    };
  },
  deserialize: (value) => readState(value),
  playerAt: (state, position) => xiangqiPieceAt(state, position)?.player,
};
