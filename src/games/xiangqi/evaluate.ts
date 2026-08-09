import type { Player } from '../../core/game/types';
import {
  xiangqiInCheck,
  xiangqiRules,
  type XiangqiPieceType,
  type XiangqiState,
} from './rules';

const MATERIAL: Readonly<Record<XiangqiPieceType, number>> = {
  general: 0,
  advisor: 250,
  elephant: 250,
  horse: 450,
  rook: 900,
  cannon: 450,
  soldier: 100,
};

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function opponentPalace(player: Player, row: number, col: number): boolean {
  return col >= 3 && col <= 5 && (player === 'first' ? row <= 2 : row >= 7);
}

function scoreFor(state: XiangqiState, player: Player): number {
  let score = 0;
  for (const piece of state.pieces) {
    if (piece.player !== player) continue;
    score += MATERIAL[piece.type];
    if (piece.type === 'soldier') {
      const crossed = player === 'first' ? piece.row <= 4 : piece.row >= 5;
      if (crossed) score += 55;
      const progress = player === 'first' ? 9 - piece.row : piece.row;
      score += progress * 6;
    }
    if ((piece.type === 'advisor' || piece.type === 'elephant')
      && opponentPalace(other(player), piece.row, piece.col)) score += 12;
  }

  const playerState: XiangqiState = state.turn === player ? state : { ...state, turn: player };
  const moves = xiangqiRules.legalMoves(playerState);
  score += moves.length * 2;
  score += moves.filter(({ to }) => opponentPalace(player, to.row, to.col)).length * 8;
  if (xiangqiInCheck(state, player)) score -= 90;
  return score;
}

export function evaluateXiangqi(state: XiangqiState, perspective: Player): number {
  const valid = xiangqiRules.deserialize(xiangqiRules.serialize(state));
  const result = xiangqiRules.result(valid);
  if (result.status === 'win') {
    const score = result.winner === perspective ? 1_000_000 : -1_000_000;
    return score;
  }
  const firstScore = scoreFor(valid, 'first') - scoreFor(valid, 'second');
  return perspective === 'first' ? firstScore : -firstScore;
}
