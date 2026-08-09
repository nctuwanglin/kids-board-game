import type { Player } from '../../core/game/types';
import { countReversiDiscs, legalReversiMovesFor, type ReversiState } from './rules';

const CORNER_WEIGHT = 100;
const MOBILITY_WEIGHT = 8;
const EDGE_WEIGHT = 4;
const DISC_WEIGHT = 1;

function ownerValue(cell: string, perspective: Player): number {
  if (cell === '.') return 0;
  const belongsToPerspective = (cell === 'B') === (perspective === 'first');
  return belongsToPerspective ? 1 : -1;
}

export function evaluateReversi(state: ReversiState, perspective: Player): number {
  const last = state.board.length - 1;
  const corners = [[0, 0], [0, last], [last, 0], [last, last]] as const;
  let cornerDifference = 0;
  let edgeDifference = 0;

  for (const [row, col] of corners) {
    cornerDifference += ownerValue(state.board[row][col], perspective);
  }

  for (let index = 1; index < last; index += 1) {
    edgeDifference += ownerValue(state.board[0][index], perspective);
    edgeDifference += ownerValue(state.board[last][index], perspective);
    edgeDifference += ownerValue(state.board[index][0], perspective);
    edgeDifference += ownerValue(state.board[index][last], perspective);
  }

  const opponent = perspective === 'first' ? 'second' : 'first';
  const mobilityDifference = legalReversiMovesFor(state, perspective).length
    - legalReversiMovesFor(state, opponent).length;
  const counts = countReversiDiscs(state);
  const discDifference = perspective === 'first'
    ? counts.first - counts.second
    : counts.second - counts.first;

  return cornerDifference * CORNER_WEIGHT
    + mobilityDifference * MOBILITY_WEIGHT
    + edgeDifference * EDGE_WEIGHT
    + discDifference * DISC_WEIGHT;
}
