import { describe, expect, it } from 'vitest';
import { getGameRules } from '../../src/core/game/registry';
import { findNpcMove } from '../../src/core/npc/search';
import { LESSONS } from '../../src/features/lessons/catalog';
import { evaluateCheckers } from '../../src/games/checkers/evaluate';
import {
  BOTTOM_CAMP,
  CHECKERS_COORDS,
  TOP_CAMP,
  toScreenPosition,
} from '../../src/games/checkers/geometry';
import {
  checkersRules,
  createCheckersState,
  type CheckersMove,
  type CheckersPlacement,
} from '../../src/games/checkers/rules';

const first = (coord: string): CheckersPlacement => ({ coord, player: 'first' });
const second = (coord: string): CheckersPlacement => ({ coord, player: 'second' });

function hasMove(state: ReturnType<typeof createCheckersState>, from: string, to: string): boolean {
  return checkersRules.legalMoves(state).some((move) => move.from === from && move.to === to);
}

describe('Chinese checkers star geometry', () => {
  it('provides 121 unique playable holes in the 17-row star', () => {
    const screenPositions = CHECKERS_COORDS.map(toScreenPosition);
    const rowCounts = Array.from({ length: 17 }, (_, row) => (
      screenPositions.filter((position) => position.row === row).length
    ));

    expect(CHECKERS_COORDS).toHaveLength(121);
    expect(new Set(CHECKERS_COORDS).size).toBe(121);
    expect(new Set(screenPositions.map(({ row, col }) => `${row},${col}`)).size).toBe(121);
    expect(rowCounts).toEqual([1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1]);
  });

  it('defines opposite ten-hole camps and maps the center to the screen center', () => {
    expect(TOP_CAMP).toHaveLength(10);
    expect(BOTTOM_CAMP).toHaveLength(10);
    expect(new Set([...TOP_CAMP, ...BOTTOM_CAMP]).size).toBe(20);
    expect(toScreenPosition('0,0')).toEqual({ row: 8, col: 12 });
  });
});

describe('Chinese checkers rules', () => {
  it('creates the official two-player setup with ten pieces in opposite camps', () => {
    const initial = checkersRules.initialState();
    const firstCoords = initial.pieces.filter(({ player }) => player === 'first').map(({ coord }) => coord);
    const secondCoords = initial.pieces.filter(({ player }) => player === 'second').map(({ coord }) => coord);

    expect(initial.pieces).toHaveLength(20);
    expect(new Set(firstCoords)).toEqual(new Set(BOTTOM_CAMP));
    expect(new Set(secondCoords)).toEqual(new Set(TOP_CAMP));
    expect(initial.turn).toBe('first');
  });

  it('offers all six adjacent directions from the empty center', () => {
    const state = createCheckersState([first('0,0')]);
    const destinations = checkersRules.legalMoves(state).map(({ to }) => to);

    expect(destinations).toEqual(expect.arrayContaining([
      '1,0', '1,-1', '0,-1', '-1,0', '-1,1', '0,1',
    ]));
    expect(destinations).toHaveLength(6);
  });

  it('generates every reachable landing in one multi-hop turn without removing jumped pieces', () => {
    const state = createCheckersState([
      first('0,0'), second('1,0'), second('3,0'), second('4,1'),
    ]);
    const moves = checkersRules.legalMoves(state).filter((move) => move.from === '0,0');

    expect(moves.map(({ to }) => to)).toEqual(expect.arrayContaining(['2,0', '4,0', '4,2']));
    const move = moves.find(({ to }) => to === '4,2')!;
    const after = checkersRules.applyMove(state, move);
    expect(after.pieces).toHaveLength(state.pieces.length);
    expect(after.pieces).toEqual(expect.arrayContaining([
      second('1,0'), second('3,0'), second('4,1'), first('4,2'),
    ]));
  });

  it('returns each recursively reachable multi-hop destination only once', () => {
    const state = createCheckersState([
      first('0,0'), second('1,0'), second('3,0'), second('4,1'),
      second('2,1'), second('1,2'), second('0,1'),
    ]);
    const destinations = checkersRules.legalMoves(state)
      .filter(({ from }) => from === '0,0')
      .map(({ to }) => to);

    expect(destinations).toEqual(expect.arrayContaining(['2,0', '4,0', '4,2', '2,2', '0,2']));
    expect(new Set(destinations).size).toBe(destinations.length);
  });

  it('vacates the origin after a reachable multi-hop so the next player can enter it', () => {
    const state = createCheckersState([
      first('0,0'), second('1,0'), second('3,0'), second('4,1'), second('0,1'),
    ]);
    const destination = checkersRules.legalMoves(state).find(({ from, to }) => (
      from === '0,0' && to === '4,2'
    ));

    expect(destination).toBeDefined();
    const after = checkersRules.applyMove(state, destination!);
    expect(after.pieces.some(({ coord }) => coord === '0,0')).toBe(false);
    expect(after.pieces).toContainEqual(first('4,2'));
    expect(after.pieces).toEqual(expect.arrayContaining([
      second('1,0'), second('3,0'), second('4,1'), second('0,1'),
    ]));
    expect(hasMove(after, '0,1', '0,0')).toBe(true);
  });

  it('never lands on an occupied hole or captures a jumped piece', () => {
    const blocked = createCheckersState([first('0,0'), second('1,0'), second('2,0')]);
    expect(hasMove(blocked, '0,0', '2,0')).toBe(false);

    const jumpable = createCheckersState([first('0,0'), second('1,0')]);
    const after = checkersRules.applyMove(jumpable, { from: '0,0', to: '2,0' });
    expect(after.pieces).toContainEqual(second('1,0'));
    expect(after.pieces).toContainEqual(first('2,0'));
  });

  it('applies only legal moves without mutating state and toggles the turn', () => {
    const state = createCheckersState([first('0,0'), second('4,-8')]);
    const serialized = checkersRules.serialize(state);
    const move: CheckersMove = { from: '0,0', to: '1,0' };
    const after = checkersRules.applyMove(state, move);

    expect(checkersRules.serialize(state)).toEqual(serialized);
    expect(after).not.toBe(state);
    expect(after.pieces).not.toBe(state.pieces);
    expect(after.turn).toBe('second');
    expect(() => checkersRules.applyMove(state, { from: '0,0', to: '3,0' }))
      .toThrow('Illegal move');
  });

  it('wins only when all ten pieces occupy the opponent camp', () => {
    const won = createCheckersState([
      ...TOP_CAMP.map(first),
    ], 'second');
    const nineInTarget = createCheckersState([
      ...TOP_CAMP.slice(0, 9).map(first),
      first('0,0'),
    ], 'first');
    const sixPieceLessonTarget = createCheckersState(TOP_CAMP.slice(0, 6).map(first));

    expect(checkersRules.result(won)).toEqual({ status: 'win', winner: 'first' });
    expect(checkersRules.result(nineInTarget)).toEqual({ status: 'playing' });
    expect(checkersRules.result(sixPieceLessonTarget)).toEqual({ status: 'playing' });
    expect(checkersRules.legalMoves(won)).toEqual([]);
  });

  it('awards second-player victory only after all ten blue pieces reach the red target camp', () => {
    const won = createCheckersState(BOTTOM_CAMP.map(second), 'first');
    const partial = createCheckersState([
      ...BOTTOM_CAMP.slice(0, 9).map(second),
      second('0,0'),
    ], 'second');

    expect(checkersRules.result(won)).toEqual({ status: 'win', winner: 'second' });
    expect(checkersRules.result(partial)).toEqual({ status: 'playing' });
    expect(checkersRules.legalMoves(won)).toEqual([]);
  });

  it('round-trips fresh state, validates coordinates, and resolves playerAt from screen positions', () => {
    const original = checkersRules.initialState();
    const restored = checkersRules.deserialize(checkersRules.serialize(original));

    expect(restored).toEqual(original);
    expect(restored.pieces).not.toBe(original.pieces);
    expect(checkersRules.playerAt(createCheckersState([first('0,0')]), toScreenPosition('0,0')))
      .toBe('first');
    expect(() => createCheckersState([first('9,9')])).toThrow('Invalid Chinese checkers');
    expect(() => checkersRules.deserialize({ pieces: [first('0,0'), second('0,0')], turn: 'first' }))
      .toThrow('Invalid Chinese checkers');
    expect(() => checkersRules.deserialize({ pieces: [], turn: 'third' }))
      .toThrow('Invalid Chinese checkers');
  });

  it('registers Chinese checkers as a built-in game', () => {
    expect(getGameRules('checkers')).toBe(checkersRules);
  });
});

describe('Chinese checkers NPC and evaluation', () => {
  it('values target progress, target occupancy, and forward mobility symmetrically', () => {
    const favorable = createCheckersState([
      ...TOP_CAMP.slice(0, 3).map(first),
      first('0,-4'),
      ...TOP_CAMP.slice(4, 8).map(second),
    ]);

    expect(evaluateCheckers(favorable, 'first')).toBeGreaterThan(0);
    expect(evaluateCheckers(favorable, 'second')).toBe(-evaluateCheckers(favorable, 'first'));
  });

  it('returns legal moves across generated reachable states and honors the deadline fallback', () => {
    let state = checkersRules.initialState();
    for (let index = 0; index < 30; index += 1) {
      if (checkersRules.result(state).status !== 'playing') state = checkersRules.initialState();
      const legal = checkersRules.legalMoves(state);
      const move = findNpcMove(checkersRules, state, {
        difficulty: 'practice', evaluate: evaluateCheckers, seed: index,
      });
      expect(legal.some((candidate) => checkersRules.isSameMove(candidate, move))).toBe(true);
      state = checkersRules.applyMove(state, move);
    }

    let tick = 0;
    const fallbackState = checkersRules.initialState();
    const fallback = findNpcMove(checkersRules, fallbackState, {
      difficulty: 'expert',
      evaluate: () => { throw new Error('deadline should stop evaluation'); },
      now: () => (tick++ === 0 ? 0 : 1_501),
      deadlineMs: 1_500,
    });
    expect(checkersRules.legalMoves(fallbackState).some((move) => (
      checkersRules.isSameMove(move, fallback)
    ))).toBe(true);
  });
});

describe('Chinese checkers lessons', () => {
  it('provides four linked pictorial stages, including a six-piece mini game', () => {
    expect(LESSONS.checkers.map(({ id }) => id)).toEqual([
      'checkers-pieces', 'checkers-step', 'checkers-mini', 'checkers-full',
    ]);
    expect(LESSONS.checkers.map(({ nextLessonId }) => nextLessonId)).toEqual([
      'checkers-step', 'checkers-mini', 'checkers-full', undefined,
    ]);
    expect(LESSONS.checkers.every(({ activity, goal }) => (
      activity.pictogram.length > 0 && activity.cueLabel.length > 0 && goal.length > 0
    ))).toBe(true);

    const mini = LESSONS.checkers.find(({ id }) => id === 'checkers-mini')!;
    expect(mini.initialState.pieces.filter(({ player }) => player === 'first')).toHaveLength(6);
    expect(mini.initialState.pieces.filter(({ player }) => player === 'second')).toHaveLength(6);
    expect(mini.initialState.pieces.every(({ coord }) => CHECKERS_COORDS.includes(coord))).toBe(true);
  });

  it('completes the step lesson only through an accepted adjacent move', () => {
    const lesson = LESSONS.checkers.find(({ id }) => id === 'checkers-step')!;
    const step = { from: '0,0', to: '1,0' };
    const jumpedFixture = createCheckersState([first('0,0'), second('1,0')]);
    const jump = { from: '0,0', to: '2,0' };

    expect(lesson.successPredicate(lesson.initialState)).toBe(false);
    expect(lesson.successMovePredicate).toBeDefined();
    expect(lesson.successMovePredicate!(
      lesson.initialState,
      step,
      checkersRules.applyMove(lesson.initialState, step),
    )).toBe(true);
    expect(lesson.successMovePredicate!(
      jumpedFixture,
      jump,
      checkersRules.applyMove(jumpedFixture, jump),
    )).toBe(false);
  });
});
