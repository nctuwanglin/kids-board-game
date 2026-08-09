import { Chess, type PieceSymbol } from 'chess.js';
import type { Player } from '../../core/game/types';
import { chessRules, type ChessState } from './rules';

const PIECE_VALUE: Readonly<Record<PieceSymbol, number>> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};
const CENTER = new Set(['d4', 'd5', 'e4', 'e5']);

export function evaluateChess(state: ChessState, perspective: Player): number {
  const valid = chessRules.deserialize(chessRules.serialize(state));
  const game = new Chess(valid.fen);
  let whiteScore = 0;

  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const value = PIECE_VALUE[piece.type] + (CENTER.has(piece.square) ? 18 : 0);
      whiteScore += piece.color === 'w' ? value : -value;
    }
  }

  const turnSign = game.turn() === 'w' ? 1 : -1;
  whiteScore += turnSign * game.moves().length * 2;
  if (game.isCheck()) whiteScore -= turnSign * 45;
  return perspective === 'first' ? whiteScore : -whiteScore;
}
