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

type FlatMove = 'fallback' | 'best' | 'late';
type FlatState =
  | { readonly node: 'root'; readonly turn: Player }
  | { readonly node: 'leaf'; readonly turn: Player; readonly score: number };

const flatScores: Readonly<Record<FlatMove, number>> = {
  fallback: 0,
  best: 20,
  late: 15,
};

const flatRules: GameRules<FlatState, FlatMove> = {
  id: 'flat-score-test',
  initialState: () => ({ node: 'root', turn: 'first' }),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => state.node === 'root' ? ['fallback', 'best', 'late'] : [],
  isSameMove: (a, b) => a === b,
  applyMove: (_state, move) => ({ node: 'leaf', turn: 'second', score: flatScores[move] }),
  result: () => ({ status: 'playing' }),
  serialize: (state) => state,
  deserialize: (value) => value as FlatState,
  playerAt: () => undefined,
};

type ForcedPassMove = 'forced-pass' | 'draw' | 'win' | 'loss';
type ForcedPassState = {
  readonly node: 'root' | 'pass' | 'draw' | 'win' | 'loss';
  readonly turn: Player;
};

const forcedPassRules: GameRules<ForcedPassState, ForcedPassMove> = {
  id: 'forced-pass-search-test',
  initialState: () => ({ node: 'root', turn: 'first' }),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => {
    if (state.node === 'root') return ['forced-pass', 'draw'];
    if (state.node === 'pass') return ['win', 'loss'];
    return [];
  },
  isSameMove: (a, b) => a === b,
  applyMove: (state, move) => {
    if (state.node === 'root' && move === 'forced-pass') return { node: 'pass', turn: 'first' };
    if (state.node === 'root' && move === 'draw') return { node: 'draw', turn: 'second' };
    if (state.node === 'pass' && move === 'win') return { node: 'win', turn: 'second' };
    if (state.node === 'pass' && move === 'loss') return { node: 'loss', turn: 'second' };
    throw new Error('Illegal forced-pass test move');
  },
  result: (state) => {
    if (state.node === 'draw') return { status: 'draw' };
    if (state.node === 'win') return { status: 'win', winner: 'first' };
    if (state.node === 'loss') return { status: 'win', winner: 'second' };
    return { status: 'playing' };
  },
  serialize: (state) => state,
  deserialize: (value) => value as ForcedPassState,
  playerAt: () => undefined,
};

type TerminalChoiceState = {
  readonly node: 'root' | 'loss' | 'draw';
  readonly turn: Player;
};

const terminalChoiceRules: GameRules<TerminalChoiceState, 'loss' | 'draw'> = {
  id: 'terminal-choice-test',
  initialState: () => ({ node: 'root', turn: 'second' }),
  currentPlayer: (state) => state.turn,
  legalMoves: (state) => state.node === 'root' ? ['loss', 'draw'] : [],
  isSameMove: (a, b) => a === b,
  applyMove: (_state, move) => ({ node: move, turn: 'first' }),
  result: (state) => {
    if (state.node === 'loss') return { status: 'win', winner: 'first' };
    if (state.node === 'draw') return { status: 'draw' };
    return { status: 'playing' };
  },
  serialize: (state) => state,
  deserialize: (value) => value as TerminalChoiceState,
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

  it('retains the best completed root candidate when a depth is interrupted', () => {
    const move = findNpcMove(flatRules, flatRules.initialState(), {
      difficulty: 'thinking',
      evaluate: (state) => state.node === 'leaf' ? state.score : 0,
      now: fakeClock([0, 1, 2, 3, 4, 5, 1501]),
      deadlineMs: 1500,
    });

    expect(move).toBe('best');
  });

  it('keeps the last fully searched choice when a deeper pass is cut short', () => {
    type State = { readonly path: readonly string[]; readonly turn: Player };
    const rules: GameRules<State, string> = {
      id: 'interrupted-depth-test',
      initialState: () => ({ path: [], turn: 'first' }),
      currentPlayer: (state) => state.turn,
      legalMoves: (state) => state.path.length === 0 ? ['weak', 'strong'] : ['reply'],
      isSameMove: (left, right) => left === right,
      applyMove: (state, move) => ({
        path: [...state.path, move],
        turn: state.turn === 'first' ? 'second' : 'first',
      }),
      result: () => ({ status: 'playing' }),
      serialize: (state) => state,
      deserialize: (value) => value as State,
      playerAt: () => undefined,
    };
    let time = 0;
    const move = findNpcMove(rules, rules.initialState(), {
      difficulty: 'thinking',
      // Time runs out right after the first, weaker move is scored at depth 2.
      evaluate: (state) => {
        if (state.path.length === 2) time = 1501;
        return state.path[0] === 'strong' ? 10 : 1;
      },
      now: () => time,
      deadlineMs: 1500,
    });

    expect(move).toBe('strong');
  });

  it('rethrows unexpected evaluator failures', () => {
    expect(() => findNpcMove(flatRules, flatRules.initialState(), {
      difficulty: 'practice',
      evaluate: () => {
        throw new Error('heuristic exploded');
      },
    })).toThrow('heuristic exploded');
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

  it('maximizes again after a forced pass leaves the root player on turn', () => {
    const move = findNpcMove(forcedPassRules, forcedPassRules.initialState(), {
      difficulty: 'thinking',
      evaluate: (state) => state.node === 'pass' ? -10 : 0,
    });

    expect(move).toBe('forced-pass');
  });

  it('prefers a terminal draw over a terminal loss from the root perspective', () => {
    const move = findNpcMove(terminalChoiceRules, terminalChoiceRules.initialState(), {
      difficulty: 'practice',
      evaluate: () => {
        throw new Error('terminal states must not use the heuristic');
      },
      seed: 4,
    });

    expect(move).toBe('draw');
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

  it('varies practice choices by seed only within the score band', () => {
    const choices = new Set<FlatMove>();

    for (let seed = 0; seed < 64; seed += 1) {
      choices.add(findNpcMove(flatRules, flatRules.initialState(), {
        difficulty: 'practice',
        evaluate: (state) => state.node === 'leaf' ? state.score : 0,
        seed,
      }));
    }

    expect(choices).toEqual(new Set<FlatMove>(['best', 'late']));
    expect([...choices].every((move) => flatScores[move] >= flatScores.best - 8)).toBe(true);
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
