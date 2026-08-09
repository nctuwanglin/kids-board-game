import type { GameRules, Player, Position } from '../../core/game/types';
import {
  AXIAL_DIRECTIONS,
  BOTTOM_CAMP,
  CHECKERS_COORDS,
  TOP_CAMP,
  isPlayableCoord,
  offsetCoord,
  toScreenPosition,
  type CheckersCoord,
} from './geometry';

export interface CheckersPiece {
  readonly coord: CheckersCoord;
  readonly player: Player;
}

export type CheckersPlacement = CheckersPiece;
export interface CheckersMove {
  readonly from: CheckersCoord;
  readonly to: CheckersCoord;
}

export interface CheckersState {
  readonly pieces: readonly CheckersPiece[];
  readonly turn: Player;
}

const OFFICIAL_PLACEMENTS: readonly CheckersPlacement[] = [
  ...BOTTOM_CAMP.map((coord) => ({ coord, player: 'first' as const })),
  ...TOP_CAMP.map((coord) => ({ coord, player: 'second' as const })),
];

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function validPlayer(value: unknown): value is Player {
  return value === 'first' || value === 'second';
}

function validatePlacements(value: unknown): value is readonly CheckersPlacement[] {
  if (!Array.isArray(value)) return false;
  const occupied = new Set<string>();
  const counts: Record<Player, number> = { first: 0, second: 0 };
  for (const piece of value) {
    if (typeof piece !== 'object' || piece === null || Array.isArray(piece)) return false;
    const candidate = piece as { coord?: unknown; player?: unknown };
    if (typeof candidate.coord !== 'string' || !isPlayableCoord(candidate.coord)
      || !validPlayer(candidate.player) || occupied.has(candidate.coord)) {
      return false;
    }
    occupied.add(candidate.coord);
    counts[candidate.player] += 1;
    if (counts[candidate.player] > 10) return false;
  }
  return true;
}

export function createCheckersState(
  placements: readonly CheckersPlacement[] = OFFICIAL_PLACEMENTS,
  turn: Player = 'first',
): CheckersState {
  if (!validPlayer(turn) || !validatePlacements(placements)) {
    throw new Error('Invalid Chinese checkers state');
  }
  return { pieces: placements.map((piece) => ({ ...piece })), turn };
}

function checkersResult(state: CheckersState): ReturnType<GameRules<CheckersState, CheckersMove>['result']> {
  const winners = (['first', 'second'] as const).filter((player) => {
    const pieces = state.pieces.filter((piece) => piece.player === player);
    const target = new Set(player === 'first' ? TOP_CAMP : BOTTOM_CAMP);
    return pieces.length === 10 && pieces.every(({ coord }) => target.has(coord));
  });
  if (winners.length === 0) return { status: 'playing' };
  const winner = winners.length === 1 ? winners[0] : other(state.turn);
  return { status: 'win', winner };
}

function movesForPiece(state: CheckersState, piece: CheckersPiece): readonly CheckersMove[] {
  if (piece.player !== state.turn) return [];
  const occupied = new Set(state.pieces.map(({ coord }) => coord));
  const stationary = new Set(occupied);
  stationary.delete(piece.coord);
  const moves: CheckersMove[] = [];

  for (const [qDelta, rDelta] of AXIAL_DIRECTIONS) {
    const destination = offsetCoord(piece.coord, qDelta, rDelta);
    if (isPlayableCoord(destination) && !occupied.has(destination)) {
      moves.push({ from: piece.coord, to: destination });
    }
  }

  const visited = new Set<CheckersCoord>([piece.coord]);
  const collectJumps = (from: CheckersCoord): void => {
    for (const [qDelta, rDelta] of AXIAL_DIRECTIONS) {
      const jumped = offsetCoord(from, qDelta, rDelta);
      const landing = offsetCoord(from, qDelta, rDelta, 2);
      if (!stationary.has(jumped) || !isPlayableCoord(landing)
        || stationary.has(landing) || visited.has(landing)) {
        continue;
      }
      visited.add(landing);
      moves.push({ from: piece.coord, to: landing });
      collectJumps(landing);
    }
  };
  collectJumps(piece.coord);
  return moves;
}

function rawLegalMoves(state: CheckersState): readonly CheckersMove[] {
  return state.pieces.flatMap((piece) => movesForPiece(state, piece));
}

function sameScreenPosition(a: Position, b: Position): boolean {
  return a.row === b.row && a.col === b.col;
}

export const checkersRules: GameRules<CheckersState, CheckersMove> = {
  id: 'checkers',
  initialState: () => createCheckersState(),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => checkersResult(state).status === 'playing' ? rawLegalMoves(state) : [],
  isSameMove: (a, b) => a.from === b.from && a.to === b.to,
  applyMove: (state, move) => {
    if (!checkersRules.legalMoves(state).some((candidate) => (
      checkersRules.isSameMove(candidate, move)
    ))) {
      throw new Error('Illegal move');
    }
    return {
      pieces: state.pieces.map((piece) => (
        piece.coord === move.from ? { ...piece, coord: move.to } : { ...piece }
      )),
      turn: other(state.turn),
    };
  },
  result: checkersResult,
  serialize: (state) => ({ pieces: state.pieces.map((piece) => ({ ...piece })), turn: state.turn }),
  deserialize: (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('Invalid Chinese checkers state');
    }
    const candidate = value as { pieces?: unknown; turn?: unknown };
    if (!validatePlacements(candidate.pieces) || !validPlayer(candidate.turn)) {
      throw new Error('Invalid Chinese checkers state');
    }
    return createCheckersState(candidate.pieces, candidate.turn);
  },
  playerAt: (state, position) => {
    const coord = CHECKERS_COORDS.find((candidate) => (
      sameScreenPosition(toScreenPosition(candidate), position)
    ));
    return coord ? state.pieces.find((piece) => piece.coord === coord)?.player : undefined;
  },
};
