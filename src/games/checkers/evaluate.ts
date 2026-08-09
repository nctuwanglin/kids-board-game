import type { Player } from '../../core/game/types';
import { BOTTOM_CAMP, TOP_CAMP, axialDistance, type CheckersCoord } from './geometry';
import { checkersRules, type CheckersState } from './rules';

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function distanceToTarget(coord: CheckersCoord, player: Player): number {
  const target = player === 'first' ? TOP_CAMP : BOTTOM_CAMP;
  return Math.min(...target.map((targetCoord) => axialDistance(coord, targetCoord)));
}

function scoreFor(state: CheckersState, player: Player): number {
  const target = new Set(player === 'first' ? TOP_CAMP : BOTTOM_CAMP);
  const pieces = state.pieces.filter((piece) => piece.player === player);
  const totalDistance = pieces.reduce((sum, piece) => sum + distanceToTarget(piece.coord, player), 0);
  const targetCount = pieces.filter(({ coord }) => target.has(coord)).length;
  const playerState = state.turn === player ? state : { ...state, turn: player };
  const backwardMoves = checkersRules.legalMoves(playerState).filter((move) => (
    distanceToTarget(move.to, player) > distanceToTarget(move.from, player)
  )).length;
  return (targetCount * 500) - (totalDistance * 25) - (backwardMoves * 4);
}

export function evaluateCheckers(state: CheckersState, perspective: Player): number {
  return scoreFor(state, perspective) - scoreFor(state, other(perspective));
}
