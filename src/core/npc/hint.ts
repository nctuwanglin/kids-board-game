import { Chess } from 'chess.js';
import { chessRules, type ChessMove, type ChessState } from '../../games/chess/rules';
import { BOTTOM_CAMP, TOP_CAMP, axialDistance } from '../../games/checkers/geometry';
import { checkersRules, type CheckersMove, type CheckersState } from '../../games/checkers/rules';
import { xiangqiRules, type XiangqiMove, type XiangqiPieceType, type XiangqiState } from '../../games/xiangqi/rules';

const distances = new Map<string, number>();
function distance(from: string, to: string): number {
  const key = `${from}|${to}`;
  const known = distances.get(key) ?? axialDistance(from, to);
  distances.set(key, known);
  return known;
}

/**
 * Chinese checkers is a race, so the hint plans the child's own next two moves: bring the
 * stragglers along and head for the far corner and the holes that are still empty.
 */
export function checkersHint(state: CheckersState): CheckersMove {
  const player = state.turn;
  const target = player === 'first' ? TOP_CAMP : BOTTOM_CAMP;
  const corner = player === 'first' ? '4,-8' : '-4,8';
  const remaining = ({ pieces }: CheckersState) => {
    const own = pieces.filter((piece) => piece.player === player).map(({ coord }) => coord);
    const empty = target.filter((coord) => !own.includes(coord));
    return own.reduce((sum, coord) => sum + distance(coord, corner) ** 2
      + (target.includes(coord) ? 0 : 3 * Math.min(...empty.map((hole) => distance(coord, hole)))), 0);
  };
  const played = (from: CheckersState, move: CheckersMove): CheckersState => ({
    pieces: from.pieces.map((piece) => (piece.coord === move.from ? { ...piece, coord: move.to } : piece)),
    turn: player,
  });
  let choice: CheckersMove | undefined;
  let best = Number.POSITIVE_INFINITY;
  for (const move of checkersRules.legalMoves(state)) {
    const next = played(state, move);
    if (checkersRules.result(next).winner === player) return move;
    const after = remaining(next);
    const followUp = Math.min(after, ...checkersRules.legalMoves(next).map((second) => remaining(played(next, second))));
    const cost = followUp + after / 10;
    if (cost < best) {
      best = cost;
      choice = move;
    }
  }
  if (!choice) throw new Error('No legal move to suggest');
  return choice;
}

/**
 * Hint search for chess and xiangqi. The general search is too slow in these games to see
 * the opponent's reply, so it would tell a child to take a guarded piece. This one always
 * plays captures out to the end before it judges a position.
 */
interface HintPosition<M> {
  /** Legal moves; gain orders captures and is 0 for quiet moves. */
  moves(): readonly { readonly move: M; readonly gain: number }[];
  play(move: M): void;
  undo(): void;
  /** Material and placement for the side to move. */
  score(): number;
  /** Whether having no legal move loses, rather than draws. */
  stuckLoses(): boolean;
}

const WIN = 1_000_000;
const MAX_DEPTH = 4;
const MAX_CAPTURES = 6;

class OutOfTime extends Error {}

export function searchHint<M>(position: HintPosition<M>, deadlineMs = 1_500, now = () => Date.now()): M {
  const startedAt = now();
  let ply = 0;
  const visit = (move: M, search: () => number) => {
    position.play(move);
    ply += 1;
    try {
      return -search();
    } finally {
      ply -= 1;
      position.undo();
    }
  };
  const inOrder = (moves: ReturnType<HintPosition<M>['moves']>) => [...moves].sort((a, b) => b.gain - a.gain);

  const search = (depth: number, captures: number, alpha: number, beta: number): number => {
    if (now() - startedAt >= deadlineMs) throw new OutOfTime();
    const moves = position.moves();
    if (moves.length === 0) return position.stuckLoses() ? ply - WIN : 0;
    let best = Number.NEGATIVE_INFINITY;
    let candidates = inOrder(moves);
    if (depth <= 0) {
      best = position.score();
      candidates = captures > 0 ? candidates.filter(({ gain }) => gain > 0) : [];
    }
    let floor = Math.max(alpha, best);
    for (const { move } of candidates) {
      if (floor >= beta) break;
      const score = visit(move, () => search(depth - 1, depth <= 0 ? captures - 1 : captures, -beta, -floor));
      best = Math.max(best, score);
      floor = Math.max(floor, best);
    }
    return best;
  };

  let ranked = inOrder(position.moves()).map(({ move }) => ({ move, score: 0 }));
  if (ranked.length === 0) throw new Error('No legal move to suggest');
  let choice = ranked[0].move;
  try {
    for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
      const scored: typeof ranked = [];
      let best = Number.NEGATIVE_INFINITY;
      for (const { move } of ranked) {
        const floor = best;
        const score = visit(move, () => search(depth, MAX_CAPTURES, Number.NEGATIVE_INFINITY, -floor));
        scored.push({ move, score });
        // The previous favourite is searched first, so a better score in a cut-short pass is still sound.
        if (score > best) {
          best = score;
          choice = move;
        }
      }
      ranked = [{ move: choice, score: best }, ...scored.filter(({ move }) => move !== choice)
        .sort((a, b) => b.score - a.score)];
      if (Math.abs(best) > WIN / 2) break;
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
  }
  return choice;
}

const centred = (index: number, size: number) => (size - 1) / 2 - Math.abs(index - (size - 1) / 2);

const CHESS_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 } as const;
const CHESS_CENTRE = { p: 5, n: 8, b: 5, r: 1, q: 1, k: -8 } as const;

export function chessHint(state: ChessState, deadlineMs?: number): ChessMove {
  const game = new Chess(chessRules.deserialize(chessRules.serialize(state)).fen);
  const san = searchHint<string>({
    moves: () => game.moves().map((move) => {
      const target = move.match(/x([a-h][1-8])/)?.[1];
      const taken = target ? CHESS_VALUE[game.get(target as Parameters<typeof game.get>[0])?.type ?? 'p'] : 0;
      const mover = CHESS_VALUE[(/^[NBRQK]/.test(move) ? move[0].toLowerCase() : 'p') as keyof typeof CHESS_VALUE];
      return { move, gain: (taken ? taken * 10 - mover : 0) + (move.includes('=Q') ? 8_000 : 0) };
    }),
    play: (move) => { game.move(move); },
    undo: () => { game.undo(); },
    score: () => {
      let white = 0;
      game.board().forEach((row, rowIndex) => row.forEach((piece, colIndex) => {
        if (!piece) return;
        const advance = piece.type === 'p' ? (piece.color === 'w' ? 6 - rowIndex : rowIndex - 1) * 4 : 0;
        const value = CHESS_VALUE[piece.type] + advance
          + CHESS_CENTRE[piece.type] * (centred(rowIndex, 8) + centred(colIndex, 8));
        white += piece.color === 'w' ? value : -value;
      }));
      return game.turn() === 'w' ? white : -white;
    },
    stuckLoses: () => game.isCheck(),
  }, deadlineMs);
  const { from, to, promotion } = game.move(san);
  return { from, to, ...(promotion ? { promotion } : {}) } as ChessMove;
}

const XIANGQI_VALUE: Readonly<Record<XiangqiPieceType, number>> = {
  general: 0, advisor: 250, elephant: 250, horse: 450, rook: 900, cannon: 450, soldier: 100,
};

export function xiangqiHint(state: XiangqiState, deadlineMs?: number): XiangqiMove {
  const line = [xiangqiRules.deserialize(xiangqiRules.serialize(state))];
  const current = () => line[line.length - 1];
  return searchHint<XiangqiMove>({
    moves: () => {
      const { pieces } = current();
      const valueAt = ({ row, col }: { row: number; col: number }) => {
        const piece = pieces.find((candidate) => candidate.row === row && candidate.col === col);
        return piece && XIANGQI_VALUE[piece.type];
      };
      return xiangqiRules.legalMoves(current()).map((move) => {
        const taken = valueAt(move.to);
        return { move, gain: taken ? taken * 10 - (valueAt(move.from) ?? 0) : 0 };
      });
    },
    play: (move) => { line.push(xiangqiRules.applyMove(current(), move)); },
    undo: () => { line.pop(); },
    score: () => {
      const { pieces, turn } = current();
      return pieces.reduce((sum, piece) => {
        const progress = piece.player === 'first' ? 9 - piece.row : piece.row;
        const placement = piece.type === 'soldier' ? progress * 6 + (progress >= 5 ? 55 : 0)
          : piece.type === 'horse' || piece.type === 'rook' ? centred(piece.col, 9) * 5 + Math.min(progress, 5) * 4
            : piece.type === 'cannon' ? centred(piece.col, 9) * 4 : 0;
        return sum + (piece.player === turn ? 1 : -1) * (XIANGQI_VALUE[piece.type] + placement);
      }, 0);
    },
    stuckLoses: () => true,
  }, deadlineMs);
}
