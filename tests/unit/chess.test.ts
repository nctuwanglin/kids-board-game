import { findNpcMove } from '../../src/core/npc/search';
import { getGameRules } from '../../src/core/game/registry';
import { evaluateChess } from '../../src/games/chess/evaluate';
import { LESSONS } from '../../src/features/lessons/catalog';
import {
  chessPieceAt,
  chessRules,
  chessState,
  chessStatus,
  squareToPosition,
  type ChessMove,
  type ChessState,
} from '../../src/games/chess/rules';

function uci(move: ChessMove): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

function play(state: ChessState, ...moves: string[]): ChessState {
  return moves.reduce((current, move) => {
    const candidate = chessRules.legalMoves(current).find((legalMove) => uci(legalMove) === move);
    if (!candidate) throw new Error(`Missing legal move: ${move}`);
    return chessRules.applyMove(current, candidate);
  }, state);
}

it.each([
  ['castling', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['e1g1', 'e1c1']],
  ['en-passant', '7k/8/8/3pP3/8/8/8/K7 w - d6 0 1', ['e5d6']],
  ['promotion', '8/P7/8/8/8/8/8/k6K w - - 0 1', ['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']],
])('exposes every legal %s move', (_name, fen, expectedMoves) => {
  expect(chessRules.legalMoves(chessState(fen)).map(uci)).toEqual(expect.arrayContaining(expectedMoves));
});

it('applies moves immutably and preserves special-move history through serialization', () => {
  const original = chessState('7k/8/8/3pP3/8/8/8/K7 w - d6 0 1');
  const serializedBefore = chessRules.serialize(original);
  const next = play(original, 'e5d6');

  expect(chessRules.serialize(original)).toEqual(serializedBefore);
  expect(next).not.toBe(original);
  expect(chessRules.deserialize(chessRules.serialize(next))).toEqual(next);
  expect(chessRules.playerAt(next, squareToPosition('d6'))).toBe('first');
  expect(chessRules.playerAt(next, squareToPosition('d5'))).toBeUndefined();
});

it.each([
  ['check', '7k/8/8/8/8/8/7R/K7 b - - 0 1', 'check', { status: 'playing' }],
  ['checkmate', '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', 'checkmate', { status: 'win', winner: 'first' }],
  ['stalemate', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'stalemate', { status: 'draw' }],
  ['insufficient material', '7k/8/8/8/8/8/8/K7 w - - 0 1', 'insufficient-material', { status: 'draw' }],
])('reports %s without replacing the shared result contract', (_name, fen, status, result) => {
  const state = chessState(fen);
  expect(chessStatus(state)).toBe(status);
  expect(chessRules.result(state)).toEqual(result);
});

it('detects threefold repetition after save and restore', () => {
  const repeated = play(
    chessRules.initialState(),
    'g1f3', 'g8f6', 'f3g1', 'f6g8',
    'g1f3', 'g8f6', 'f3g1', 'f6g8',
  );
  const restored = chessRules.deserialize(chessRules.serialize(repeated));

  expect(chessStatus(restored)).toBe('threefold-repetition');
  expect(chessRules.result(restored)).toEqual({ status: 'draw' });
});

it('detects the fifty-move rule at one hundred halfmoves', () => {
  const state = chessState('7k/8/8/8/8/8/R7/K7 w - - 99 50');
  const drawn = play(state, 'a2a3');

  expect(chessStatus(drawn)).toBe('fifty-move');
  expect(chessRules.result(drawn)).toEqual({ status: 'draw' });
});

it.each([
  null,
  { version: 1, initialFen: 7, fen: '', moves: [] },
  { version: 1, initialFen: 'not a fen', fen: 'not a fen', moves: [] },
  {
    version: 1,
    initialFen: '7k/8/8/8/8/8/8/K7 w - - 0 1',
    fen: '7k/8/8/8/8/8/8/K7 w - - 0 1',
    moves: [{ from: 'a1', to: 'a8' }],
  },
  {
    version: 1,
    initialFen: '7k/8/8/8/8/8/8/K7 w - - 0 1',
    fen: '7k/8/8/8/8/8/8/K7 b - - 0 1',
    moves: [],
  },
  {
    version: 1,
    initialFen: '8/8/8/8/8/8/4k3/4K3 w - - 0 1',
    fen: '8/8/8/8/8/8/4k3/4K3 w - - 0 1',
    moves: [],
  },
  {
    version: 1,
    initialFen: '4k3/8/8/8/8/8/8/4K3 w K - 0 1',
    fen: '4k3/8/8/8/8/8/8/4K3 w K - 0 1',
    moves: [],
  },
])('rejects malformed, illegal, or internally inconsistent saved chess state %#', (value) => {
  expect(() => chessRules.deserialize(value)).toThrow('Invalid chess state');
});

it('rejects an invalid position at the public state-construction boundary', () => {
  expect(() => chessState('8/8/8/8/8/8/4k3/4K3 w - - 0 1')).toThrow('Invalid chess state');
});

it.each([
  ['nine pawns', '7k/pppppppp/8/p7/8/8/8/K7 w - - 0 1'],
  ['an unpaid extra queen', '7k/8/8/8/8/8/PPPPPPPP/K2QQ3 w - - 0 1'],
  ['an unpaid extra rook', '7k/8/8/8/8/8/PPPPPPPP/KRRR4 w - - 0 1'],
])('rejects impossible material: %s', (_name, fen) => {
  expect(() => chessState(fen)).toThrow('Invalid chess state');
  expect(() => chessRules.deserialize({ version: 1, initialFen: fen, fen, moves: [] }))
    .toThrow('Invalid chess state');
});

it('accepts promotion surplus paid for by a missing pawn across serialization', () => {
  const before = chessState('7k/P7/8/8/8/8/1PPPPPPP/K2Q4 w - - 0 1');
  const promoted = play(before, 'a7a8q');

  expect(chessRules.deserialize(chessRules.serialize(promoted))).toEqual(promoted);
  expect(chessRules.legalMoves(promoted).length).toBeGreaterThan(0);
});

it('teaches rook, bishop, and knight movement with a move-specific success target', () => {
  const lesson = LESSONS.chess.find(({ id }) => id === 'chess-moves')!;
  const pieceAt = (square: Parameters<typeof squareToPosition>[0]) => (
    chessPieceAt(lesson.initialState, squareToPosition(square))?.type
  );
  const succeeds = (moveCode: string) => {
    const move = chessRules.legalMoves(lesson.initialState).find((candidate) => uci(candidate) === moveCode)!;
    return lesson.successMovePredicate?.(
      lesson.initialState,
      move,
      chessRules.applyMove(lesson.initialState, move),
    );
  };

  expect([pieceAt('d2'), pieceAt('b2'), pieceAt('f3')]).toEqual(['r', 'b', 'n']);
  expect(lesson.successPredicate(lesson.initialState)).toBe(false);
  expect(succeeds('d2d4')).toBe(true);
  expect(succeeds('b2e5')).toBe(true);
  expect(succeeds('f3h4')).toBe(true);
  expect(succeeds('h1g1')).toBe(false);
});

it('registers chess and gives the NPC only a legal move', () => {
  const state = chessRules.initialState();
  const move = findNpcMove(chessRules, state, {
    difficulty: 'practice',
    evaluate: evaluateChess,
    deadlineMs: 100,
    seed: 4,
  });

  expect(getGameRules('chess')).toBe(chessRules);
  expect(chessRules.legalMoves(state).some((candidate) => chessRules.isSameMove(candidate, move))).toBe(true);
});

it('prefers winning a queen over a quiet move from the same position', () => {
  const state = chessState('3q3k/8/8/8/8/8/3R4/7K w - - 0 1');
  const capture = play(state, 'd2d8');
  const quiet = play(state, 'd2d3');

  expect(evaluateChess(capture, 'first')).toBeGreaterThan(evaluateChess(quiet, 'first'));
  expect(evaluateChess(state, 'first')).toBe(-evaluateChess(state, 'second'));
});
