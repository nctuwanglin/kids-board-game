import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { GameResult, GameRules, Player, Position } from '../../core/game/types';

export type ChessPromotion = 'q' | 'r' | 'b' | 'n';

export interface ChessMove {
  readonly from: Square;
  readonly to: Square;
  readonly promotion?: ChessPromotion;
}

export interface ChessState {
  readonly version: 1;
  readonly initialFen: string;
  readonly fen: string;
  readonly moves: readonly ChessMove[];
}

export type ChessStatus =
  | 'playing'
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'threefold-repetition'
  | 'fifty-move'
  | 'insufficient-material';

export interface ChessPiece {
  readonly type: PieceSymbol;
  readonly color: Color;
}

export interface ChessBoardPiece extends ChessPiece {
  readonly square: Square;
  readonly position: Position;
}

const FILES = 'abcdefgh';
const INITIAL_FEN = new Chess().fen();

function invalidState(_cause?: unknown): Error {
  return new Error('Invalid chess state');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSquare(value: unknown): value is Square {
  return typeof value === 'string' && /^[a-h][1-8]$/.test(value);
}

function isPromotion(value: unknown): value is ChessPromotion {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n';
}

function readMove(value: unknown): ChessMove {
  if (!isRecord(value) || !isSquare(value.from) || !isSquare(value.to)
    || (value.promotion !== undefined && !isPromotion(value.promotion))) {
    throw invalidState();
  }
  return value.promotion === undefined
    ? { from: value.from, to: value.to }
    : { from: value.from, to: value.to, promotion: value.promotion };
}

function requirePiece(game: Chess, square: Square, type: PieceSymbol, color: Color): void {
  const piece = game.get(square);
  if (piece?.type !== type || piece.color !== color) throw invalidState();
}

function validateMaterial(
  pieces: readonly { readonly type: PieceSymbol; readonly color: Color }[],
  color: Color,
): void {
  const side = pieces.filter((piece) => piece.color === color);
  const count = (type: PieceSymbol) => side.filter((piece) => piece.type === type).length;
  const pawns = count('p');
  if (count('k') !== 1 || pawns > 8 || side.length > 16) throw invalidState();

  const promotionSurplus = Math.max(0, count('q') - 1)
    + Math.max(0, count('r') - 2)
    + Math.max(0, count('b') - 2)
    + Math.max(0, count('n') - 2);
  if (promotionSurplus > 8 - pawns) throw invalidState();
}

function validatePosition(game: Chess): void {
  const pieces = game.board().flatMap((row) => row.filter((piece) => piece !== null));
  validateMaterial(pieces, 'w');
  validateMaterial(pieces, 'b');
  const whiteKing = pieces.find((piece) => piece.type === 'k' && piece.color === 'w');
  const blackKing = pieces.find((piece) => piece.type === 'k' && piece.color === 'b');
  if (!whiteKing || !blackKing) throw invalidState();

  const whitePosition = squareToPosition(whiteKing.square);
  const blackPosition = squareToPosition(blackKing.square);
  if (Math.max(
    Math.abs(whitePosition.row - blackPosition.row),
    Math.abs(whitePosition.col - blackPosition.col),
  ) <= 1) throw invalidState();

  if (pieces.some((piece) => piece.type === 'p'
    && (piece.square[1] === '1' || piece.square[1] === '8'))) throw invalidState();

  const castling = game.fen().split(' ')[2];
  if (castling.includes('K')) {
    requirePiece(game, 'e1', 'k', 'w');
    requirePiece(game, 'h1', 'r', 'w');
  }
  if (castling.includes('Q')) {
    requirePiece(game, 'e1', 'k', 'w');
    requirePiece(game, 'a1', 'r', 'w');
  }
  if (castling.includes('k')) {
    requirePiece(game, 'e8', 'k', 'b');
    requirePiece(game, 'h8', 'r', 'b');
  }
  if (castling.includes('q')) {
    requirePiece(game, 'e8', 'k', 'b');
    requirePiece(game, 'a8', 'r', 'b');
  }

  const waitingKing = game.turn() === 'w' ? blackKing : whiteKing;
  if (game.isAttacked(waitingKing.square, game.turn())) throw invalidState();
}

function replay(initialFen: string, moves: readonly ChessMove[]): Chess {
  let game: Chess;
  try {
    game = new Chess(initialFen);
    validatePosition(game);
    for (const move of moves) game.move(move, { strict: true });
  } catch (error) {
    throw invalidState(error);
  }
  return game;
}

function validated(state: ChessState): Chess {
  if (!isRecord(state) || state.version !== 1 || typeof state.initialFen !== 'string'
    || typeof state.fen !== 'string' || !Array.isArray(state.moves)) {
    throw invalidState();
  }
  const moves = state.moves.map(readMove);
  const game = replay(state.initialFen, moves);
  if (game.fen() !== state.fen) throw invalidState();
  return game;
}

function toState(initialFen: string, game: Chess, moves: readonly ChessMove[]): ChessState {
  return {
    version: 1,
    initialFen,
    fen: game.fen(),
    moves: moves.map((move) => ({ ...move })),
  };
}

function moveFromChessJs(move: { from: string; to: string; promotion?: string }): ChessMove {
  const base = { from: move.from as Square, to: move.to as Square };
  return isPromotion(move.promotion) ? { ...base, promotion: move.promotion } : base;
}

export function chessState(fen = INITIAL_FEN): ChessState {
  let game: Chess;
  try {
    game = new Chess(fen);
    validatePosition(game);
  } catch (error) {
    throw invalidState(error);
  }
  return toState(game.fen(), game, []);
}

export function squareToPosition(square: Square): Position {
  return { row: 8 - Number(square[1]), col: FILES.indexOf(square[0]) };
}

export function positionToSquare(position: Position): Square | undefined {
  if (!Number.isInteger(position.row) || !Number.isInteger(position.col)
    || position.row < 0 || position.row > 7 || position.col < 0 || position.col > 7) {
    return undefined;
  }
  return `${FILES[position.col]}${8 - position.row}` as Square;
}

export function chessPieceAt(state: ChessState, position: Position): ChessPiece | undefined {
  const square = positionToSquare(position);
  if (!square) return undefined;
  const piece = validated(state).get(square);
  return piece ? { type: piece.type, color: piece.color } : undefined;
}

export function chessBoardPieces(state: ChessState): readonly ChessBoardPiece[] {
  return validated(state).board().flatMap((row) => row.flatMap((piece) => (
    piece ? [{
      square: piece.square,
      position: squareToPosition(piece.square),
      type: piece.type,
      color: piece.color,
    }] : []
  )));
}

export function chessStatus(state: ChessState): ChessStatus {
  const game = validated(state);
  if (game.isCheckmate()) return 'checkmate';
  if (game.isStalemate()) return 'stalemate';
  if (game.isInsufficientMaterial()) return 'insufficient-material';
  if (game.isThreefoldRepetition()) return 'threefold-repetition';
  if (game.isDrawByFiftyMoves()) return 'fifty-move';
  if (game.isCheck()) return 'check';
  return 'playing';
}

function playerForColor(color: Color): Player {
  return color === 'w' ? 'first' : 'second';
}

export const chessRules: GameRules<ChessState, ChessMove> = {
  id: 'chess',
  initialState: () => chessState(),
  currentPlayer: (state) => playerForColor(validated(state).turn()),
  legalMoves: (state) => validated(state).moves({ verbose: true }).map(moveFromChessJs),
  isSameMove: (a, b) => a.from === b.from && a.to === b.to
    && (a.promotion ?? null) === (b.promotion ?? null),
  applyMove: (state, move) => {
    const game = validated(state);
    const legalMove = chessRules.legalMoves(state).find((candidate) => chessRules.isSameMove(candidate, move));
    if (!legalMove) throw new Error('Illegal chess move');
    game.move(legalMove, { strict: true });
    return toState(state.initialFen, game, [...state.moves, legalMove]);
  },
  result: (state): GameResult => {
    const game = validated(state);
    if (game.isCheckmate()) {
      return { status: 'win', winner: game.turn() === 'w' ? 'second' : 'first' };
    }
    if (game.isStalemate() || game.isInsufficientMaterial()
      || game.isThreefoldRepetition() || game.isDrawByFiftyMoves()) {
      return { status: 'draw' };
    }
    return { status: 'playing' };
  },
  serialize: (state) => {
    validated(state);
    return {
      version: 1,
      initialFen: state.initialFen,
      fen: state.fen,
      moves: state.moves.map((move) => ({ ...move })),
    };
  },
  deserialize: (value) => {
    if (!isRecord(value) || value.version !== 1 || typeof value.initialFen !== 'string'
      || typeof value.fen !== 'string' || !Array.isArray(value.moves)) {
      throw invalidState();
    }
    const state: ChessState = {
      version: 1,
      initialFen: value.initialFen,
      fen: value.fen,
      moves: value.moves.map(readMove),
    };
    validated(state);
    return toState(state.initialFen, replay(state.initialFen, state.moves), state.moves);
  },
  playerAt: (state, position) => {
    const piece = chessPieceAt(state, position);
    return piece ? playerForColor(piece.color) : undefined;
  },
};
