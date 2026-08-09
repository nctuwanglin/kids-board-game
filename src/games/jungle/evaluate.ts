import type { Player } from '../../core/game/types';
import { jungleRules, type JungleState } from './rules';

const MATERIAL = {
  rat: 100, cat: 200, dog: 300, wolf: 400, leopard: 500, tiger: 650, lion: 700, elephant: 800,
} as const;

function other(player: Player): Player {
  return player === 'first' ? 'second' : 'first';
}

function scoreFor(state: JungleState, player: Player): number {
  let score = 0;
  const opponentDenRow = player === 'first' ? 0 : 8;
  for (let row = 0; row < state.pieces.length; row += 1) {
    for (let col = 0; col < state.pieces[row].length; col += 1) {
      const piece = state.pieces[row][col];
      if (!piece || piece.player !== player) continue;
      score += MATERIAL[piece.animal];
      score += (10 - (Math.abs(opponentDenRow - row) + Math.abs(3 - col))) * 12;
      const terrain = state.terrain[row][col];
      if (terrain.kind === 'trap' && terrain.owner !== player) score -= 180;
    }
  }

  const threatState = state.turn === player ? state : { ...state, turn: player };
  for (const move of jungleRules.legalMoves(threatState)) {
    const target = state.pieces[move.to.row][move.to.col];
    if (target?.player === other(player)) score += MATERIAL[target.animal] / 5;
  }
  return score;
}

export function evaluateJungle(state: JungleState, perspective: Player): number {
  return scoreFor(state, perspective) - scoreFor(state, other(perspective));
}
