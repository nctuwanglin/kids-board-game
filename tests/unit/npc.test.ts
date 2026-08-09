import { describe, expect, it } from 'vitest';
import type { GameRules, Player } from '../../src/core/game/types';
import { findNpcMove } from '../../src/core/npc/search';
import { evaluateReversi } from '../../src/games/reversi/evaluate';
import { createReversiState, reversiRules, reversiStateFromRows } from '../../src/games/reversi/rules';

function fakeClock(values: readonly number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

type LastStoneState = { readonly remaining: number; readonly turn: Player };

const lastStoneRules: GameRules<LastStoneState, number> = {
  id: 'last-stone-test',
  initialState: () => ({ remaining: 1, turn: 'first' }),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => state.remaining > 0 ? [1] : [],
  isSameMove: (a, b) => a === b,
  applyMove: (state) => ({
    remaining: state.remaining - 1,
    turn: state.turn === 'first' ? 'second' : 'first',
  }),
  result: (state) => state.remaining === 0
    ? { status: 'win', winner: state.turn === 'first' ? 'second' : 'first' }
    : { status: 'playing' },
  serialize: (state) => state,
  deserialize: (value) => value as LastStoneState,
  playerAt: () => undefined,
};

describe('generic NPC search', () => {
  it('always returns a legal fallback before the supplied deadline', () => {
    const state = reversiRules.initialState();
    const legal = reversiRules.legalMoves(state);
    const move = findNpcMove(reversiRules, state, {
      difficulty: 'thinking',
      evaluate: evaluateReversi,
      now: fakeClock([0, 5, 10, 1501]),
      deadlineMs: 1500,
    });

    expect(legal.some((candidate) => reversiRules.isSameMove(candidate, move))).toBe(true);
  });

  it('returns the legal fallback even when the deadline expires before evaluation', () => {
    const state = createReversiState(4);
    const legal = reversiRules.legalMoves(state);
    const move = findNpcMove(reversiRules, state, {
      difficulty: 'expert',
      evaluate: () => {
        throw new Error('deadline should prevent evaluation');
      },
      now: fakeClock([0, 1501]),
      deadlineMs: 1500,
    });

    expect(legal.some((candidate) => reversiRules.isSameMove(candidate, move))).toBe(true);
  });

  it('uses terminal win/loss scores before invoking the injected heuristic', () => {
    const move = findNpcMove(lastStoneRules, lastStoneRules.initialState(), {
      difficulty: 'practice',
      evaluate: () => {
        throw new Error('terminal state must not be heuristically evaluated');
      },
      seed: 7,
    });

    expect(move).toBe(1);
  });

  it('makes practice variation reproducible without mutating the state', () => {
    const state = createReversiState(8);
    const before = reversiRules.serialize(state);
    const options = { difficulty: 'practice' as const, evaluate: evaluateReversi, seed: 2026 };

    const first = findNpcMove(reversiRules, state, options);
    const second = findNpcMove(reversiRules, state, options);

    expect(reversiRules.isSameMove(first, second)).toBe(true);
    expect(reversiRules.serialize(state)).toEqual(before);
  });

  it('throws a clear error instead of inventing a move when none is legal', () => {
    const terminal = reversiStateFromRows(['BBBB', 'BBBB', 'BBBB', 'BBBB'], 'first');

    expect(() => findNpcMove(reversiRules, terminal, {
      difficulty: 'practice',
      evaluate: evaluateReversi,
    })).toThrow('NPC cannot move');
  });

  it('returns a legal move in 1,000 generated reachable states', () => {
    let state = createReversiState(4);

    for (let index = 0; index < 1_000; index += 1) {
      if (reversiRules.result(state).status !== 'playing') state = createReversiState(4);
      const legal = reversiRules.legalMoves(state);
      const move = findNpcMove(reversiRules, state, {
        difficulty: 'practice',
        evaluate: evaluateReversi,
        seed: index,
      });

      expect(legal.some((candidate) => reversiRules.isSameMove(candidate, move))).toBe(true);
      state = reversiRules.applyMove(state, move);
    }
  });
});

describe('Reversi evaluation', () => {
  it('values corners, edges, mobility and disc difference from either perspective', () => {
    const state = reversiStateFromRows([
      'B.....',
      '.W....',
      '..BW..',
      '..WB..',
      '......',
      '......',
    ], 'first');

    expect(evaluateReversi(state, 'first')).toBeGreaterThan(0);
    expect(evaluateReversi(state, 'second')).toBe(-evaluateReversi(state, 'first'));
  });
});
