import { describe, expect, it } from 'vitest';
import type { Player } from '../../src/core/game/types';
import { LESSONS } from '../../src/features/lessons/catalog';
import {
  countReversiDiscs,
  createReversiState,
  reversiRules,
  reversiStateFromRows,
} from '../../src/games/reversi/rules';

describe('reversi rules', () => {
  it.each([4, 6, 8])('creates a legal %i×%i opening with explicit player colours', (boardSize) => {
    const state = createReversiState(boardSize);
    const middle = boardSize / 2;

    expect(state.board).toHaveLength(boardSize);
    expect(state.board.every((row) => row.length === boardSize)).toBe(true);
    expect(state.board[middle - 1][middle - 1]).toBe('W');
    expect(state.board[middle - 1][middle]).toBe('B');
    expect(state.board[middle][middle - 1]).toBe('B');
    expect(state.board[middle][middle]).toBe('W');
    expect(reversiRules.currentPlayer(state)).toBe('first');
    expect(reversiRules.playerAt(state, { row: middle - 1, col: middle })).toBe('first');
    expect(reversiRules.playerAt(state, { row: middle - 1, col: middle - 1 })).toBe('second');
    expect(reversiRules.legalMoves(state)).toHaveLength(4);
  });

  it('maps black to first and white to second consistently', () => {
    const state = reversiStateFromRows(['BW..', '....', '....', '....'], 'second');
    const expected: Record<'B' | 'W', Player> = { B: 'first', W: 'second' };

    expect(reversiRules.playerAt(state, { row: 0, col: 0 })).toBe(expected.B);
    expect(reversiRules.playerAt(state, { row: 0, col: 1 })).toBe(expected.W);
    expect(reversiRules.playerAt(state, { row: 0, col: 2 })).toBeUndefined();
  });

  it('flips every disc in a bracketed direction', () => {
    const state = reversiStateFromRows([
      '......',
      '.W.B..',
      '..WWB.',
      '.BWB..',
      '......',
      '......',
    ], 'first');

    const next = reversiRules.applyMove(state, { row: 2, col: 1 });

    expect(next.board[2]).toBe('.BBBB.');
    expect(reversiRules.currentPlayer(next)).toBeDefined();
  });

  it('flips all bracketed directions in one move without mutating the prior state', () => {
    const state = reversiStateFromRows([
      '......',
      '.B.B..',
      '..WW..',
      '.BW...',
      '......',
      '......',
    ], 'first');
    const original = state.board.map((row) => row);

    const next = reversiRules.applyMove(state, { row: 3, col: 3 });

    expect(next.board[2][2]).toBe('B');
    expect(next.board[2][3]).toBe('B');
    expect(next.board[3][2]).toBe('B');
    expect(state.board).toEqual(original);
    expect(next.board).not.toBe(state.board);
  });

  it('rejects occupied squares and empty placements that bracket nothing', () => {
    const state = createReversiState(4);

    expect(() => reversiRules.applyMove(state, { row: 1, col: 1 })).toThrow('Illegal move');
    expect(() => reversiRules.applyMove(state, { row: 0, col: 0 })).toThrow('Illegal move');
  });

  it('forces a pass by retaining the mover when the opponent has no legal move', () => {
    const state = reversiStateFromRows([
      'BWW.',
      'BBBW',
      '....',
      '....',
    ], 'first');

    const afterFirstMove = reversiRules.applyMove(state, { row: 0, col: 3 });

    expect(reversiRules.currentPlayer(afterFirstMove)).toBe('first');
    expect(reversiRules.legalMoves(afterFirstMove)).toContainEqual({ row: 2, col: 3 });
    expect(reversiRules.result(afterFirstMove)).toEqual({ status: 'playing' });
  });

  it('ends after both players have no move and awards the game by final disc count', () => {
    const state = reversiStateFromRows([
      'BWW.',
      'BBBW',
      '....',
      '....',
    ], 'first');
    const afterForcedPass = reversiRules.applyMove(state, { row: 0, col: 3 });
    const terminal = reversiRules.applyMove(afterForcedPass, { row: 2, col: 3 });

    expect(reversiRules.legalMoves(terminal)).toEqual([]);
    expect(countReversiDiscs(terminal)).toEqual({ first: 9, second: 0, empty: 7 });
    expect(reversiRules.result(terminal)).toEqual({ status: 'win', winner: 'first' });

    const draw = reversiStateFromRows(['BWBW', 'WBWB', 'BWBW', 'WBWB'], 'first');
    expect(reversiRules.result(draw)).toEqual({ status: 'draw' });
  });

  it('round-trips serialized state without sharing mutable board rows', () => {
    const state = createReversiState(6);
    const restored = reversiRules.deserialize(reversiRules.serialize(state));

    expect(restored).toEqual(state);
    expect(restored).not.toBe(state);
    expect(restored.board).not.toBe(state.board);
  });

  it.each([
    ['unsupported dimensions', { board: ['..', '..'], turn: 'first' }],
    ['unequal row lengths', { board: ['....', '...', '....', '....'], turn: 'first' }],
    ['unknown board cells', { board: ['....', '.X..', '....', '....'], turn: 'first' }],
    ['invalid current player', { board: ['....', '.WB.', '.BW.', '....'], turn: 'third' }],
  ])('rejects malformed serialized state: %s', (_label, value) => {
    expect(() => reversiRules.deserialize(value)).toThrow('Invalid Reversi');
  });
});

describe('reversi lessons', () => {
  it('provides a linked four-stage 4×4, 6×6 and 8×8 course', () => {
    expect(LESSONS.reversi.map(({ id }) => id)).toEqual([
      'reversi-pieces',
      'reversi-moves-4',
      'reversi-mini-6',
      'reversi-full-8',
    ]);
    expect(LESSONS.reversi.map(({ boardSize }) => boardSize)).toEqual([4, 4, 6, 8]);
    expect(LESSONS.reversi.map(({ nextLessonId }) => nextLessonId)).toEqual([
      'reversi-moves-4',
      'reversi-mini-6',
      'reversi-full-8',
      undefined,
    ]);
  });

  it('completes the first lesson only after one exact legal move event', () => {
    const piecesLesson = LESSONS.reversi[0];
    const legalMove = reversiRules.legalMoves(piecesLesson.initialState)[0];
    const afterLegalMove = reversiRules.applyMove(piecesLesson.initialState, legalMove);

    expect(piecesLesson.successPredicate(piecesLesson.initialState)).toBe(false);
    expect(piecesLesson.successMovePredicate).toEqual(expect.any(Function));
    expect(piecesLesson.successMovePredicate?.(
      piecesLesson.initialState,
      legalMove,
      afterLegalMove,
    )).toBe(true);
    expect(piecesLesson.successMovePredicate?.(
      piecesLesson.initialState,
      { row: 0, col: 0 },
      afterLegalMove,
    )).toBe(false);
    expect(piecesLesson.successMovePredicate?.(
      piecesLesson.initialState,
      legalMove,
      piecesLesson.initialState,
    )).toBe(false);
  });

  it('recognizes one 4×4 bracket and a three-disc 6×6 flip', () => {
    const movesLesson = LESSONS.reversi[1];
    const afterBracket = reversiRules.applyMove(
      movesLesson.initialState,
      reversiRules.legalMoves(movesLesson.initialState)[0],
    );
    expect(movesLesson.successPredicate(afterBracket)).toBe(true);

    const miniLesson = LESSONS.reversi[2];
    const afterTripleFlip = reversiRules.applyMove(miniLesson.initialState, { row: 3, col: 3 });
    expect(miniLesson.successPredicate(afterTripleFlip)).toBe(true);
    expect(miniLesson.successPredicate(miniLesson.initialState)).toBe(false);
  });

  it('only completes the full 8×8 lesson at a normal terminal result', () => {
    const fullLesson = LESSONS.reversi[3];
    expect(fullLesson.successPredicate(fullLesson.initialState)).toBe(false);
    expect(fullLesson.successPredicate(
      reversiStateFromRows(['BBBB', 'BBBB', 'BBBB', 'BBBB'], 'first'),
    )).toBe(true);
  });
});
