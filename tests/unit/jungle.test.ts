import { describe, expect, it } from 'vitest';
import { getGameRules } from '../../src/core/game/registry';
import { findNpcMove } from '../../src/core/npc/search';
import { LESSONS } from '../../src/features/lessons/catalog';
import { gameAdapterFor } from '../../src/features/play/gameAdapters';
import { createSession } from '../../src/core/game/session';
import { evaluateJungle } from '../../src/games/jungle/evaluate';
import {
  createJungleState,
  jungleRules,
  type Animal,
  type JungleMove,
  type JunglePlacement,
} from '../../src/games/jungle/rules';
import { reversiRules } from '../../src/games/reversi/rules';

function state(
  placements: readonly JunglePlacement[],
  turn: 'first' | 'second' = 'first',
) {
  return createJungleState(placements, turn);
}

function hasMove(position: ReturnType<typeof state>, from: [number, number], to: [number, number]) {
  return jungleRules.legalMoves(position).some((move) => (
    move.from.row === from[0] && move.from.col === from[1]
      && move.to.row === to[0] && move.to.col === to[1]
  ));
}

const first = (animal: Animal, row: number, col: number): JunglePlacement => ({
  animal, player: 'first', row, col,
});
const second = (animal: Animal, row: number, col: number): JunglePlacement => ({
  animal, player: 'second', row, col,
});

describe('Jungle rules', () => {
  it('creates the official 7×9 setup with terrain separate from pieces', () => {
    const initial = jungleRules.initialState();

    expect(initial.pieces).toHaveLength(9);
    expect(initial.pieces.every((row) => row.length === 7)).toBe(true);
    expect(initial.terrain).toHaveLength(9);
    expect(initial.terrain[3][1]).toEqual({ kind: 'water' });
    expect(initial.terrain[0][3]).toEqual({ kind: 'den', owner: 'second' });
    expect(initial.terrain[8][2]).toEqual({ kind: 'trap', owner: 'first' });
    expect(initial.pieces[6][0]).toMatchObject({ animal: 'elephant', player: 'first' });
    expect(initial.pieces[2][6]).toMatchObject({ animal: 'elephant', player: 'second' });
  });

  it('allows equal or lower rank captures and rejects a stronger target', () => {
    expect(hasMove(state([first('dog', 4, 3), second('cat', 3, 3)]), [4, 3], [3, 3])).toBe(true);
    expect(hasMove(state([first('cat', 4, 3), second('dog', 3, 3)]), [4, 3], [3, 3])).toBe(false);
  });

  it('lets the rat capture the elephant but never the elephant capture the rat', () => {
    expect(hasMove(state([first('rat', 4, 3), second('elephant', 3, 3)]), [4, 3], [3, 3])).toBe(true);
    expect(hasMove(state([first('elephant', 4, 3), second('rat', 3, 3)]), [4, 3], [3, 3])).toBe(false);
  });

  it('prevents land and water rats from capturing across the bank', () => {
    expect(hasMove(state([first('rat', 3, 0), second('rat', 3, 1)]), [3, 0], [3, 1])).toBe(false);
    expect(hasMove(state([first('rat', 3, 1), second('rat', 3, 0)]), [3, 1], [3, 0])).toBe(false);
    expect(hasMove(state([first('rat', 3, 1), second('rat', 3, 2)]), [3, 1], [3, 2])).toBe(true);
  });

  it.each(['lion', 'tiger'] as const)('%s jumps across an empty river', (animal) => {
    expect(hasMove(state([first(animal, 3, 0), second('cat', 8, 6)]), [3, 0], [3, 3])).toBe(true);
    expect(hasMove(state([first(animal, 2, 1), second('cat', 8, 6)]), [2, 1], [6, 1])).toBe(true);
  });

  it('blocks a lion river jump when a rat occupies the path', () => {
    const blocked = state([first('lion', 3, 0), second('rat', 3, 1)]);
    expect(hasMove(blocked, [3, 0], [3, 3])).toBe(false);
  });

  it('only permits rats to enter water', () => {
    expect(hasMove(state([first('rat', 3, 0), second('cat', 8, 6)]), [3, 0], [3, 1])).toBe(true);
    expect(hasMove(state([first('dog', 3, 0), second('cat', 8, 6)]), [3, 0], [3, 1])).toBe(false);
    expect(hasMove(state([first('lion', 2, 1), second('cat', 8, 6)]), [2, 1], [3, 1])).toBe(false);
  });

  it('weakens a piece only in the opponent trap', () => {
    const opponentTrap = state([first('rat', 1, 3), second('cat', 1, 2)], 'second');
    const ownTrap = state([first('elephant', 7, 3), second('cat', 7, 2)], 'second');
    const trappedRat = state([first('elephant', 7, 2), second('rat', 7, 3)]);
    const trappedAttacker = state([first('rat', 1, 3), second('elephant', 1, 2)]);

    expect(hasMove(opponentTrap, [1, 2], [1, 3])).toBe(true);
    expect(hasMove(ownTrap, [7, 2], [7, 3])).toBe(false);
    expect(hasMove(trappedRat, [7, 2], [7, 3])).toBe(true);
    expect(hasMove(trappedAttacker, [1, 3], [1, 2])).toBe(false);
  });

  it('forbids entering the mover own den but allows entering the opponent den to win', () => {
    expect(hasMove(state([first('cat', 8, 3)]), [8, 3], [8, 3])).toBe(false);
    expect(hasMove(state([first('cat', 8, 2)]), [8, 2], [8, 3])).toBe(false);

    const ready = state([first('cat', 1, 3), second('rat', 8, 6)]);
    const won = jungleRules.applyMove(ready, {
      from: { row: 1, col: 3 },
      to: { row: 0, col: 3 },
    });
    expect(jungleRules.result(won)).toEqual({ status: 'win', winner: 'first' });
  });

  it('wins by eliminating every opposing piece', () => {
    const ready = state([first('cat', 4, 3), second('rat', 3, 3)]);
    const won = jungleRules.applyMove(ready, {
      from: { row: 4, col: 3 },
      to: { row: 3, col: 3 },
    });
    expect(jungleRules.result(won)).toEqual({ status: 'win', winner: 'first' });
  });

  it('awards the win when the side to move has pieces but no legal move', () => {
    const immobilized = state([
      first('cat', 0, 0),
      second('elephant', 0, 1),
      second('elephant', 1, 0),
    ]);

    expect(jungleRules.legalMoves(immobilized)).toEqual([]);
    expect(jungleRules.result(immobilized)).toEqual({ status: 'win', winner: 'second' });
  });

  it('rejects illegal moves and applies legal moves without mutating nested state', () => {
    const before = state([first('dog', 4, 3), second('cat', 3, 3)]);
    const serialized = jungleRules.serialize(before);
    const move: JungleMove = { from: { row: 4, col: 3 }, to: { row: 3, col: 3 } };
    const after = jungleRules.applyMove(before, move);

    expect(jungleRules.serialize(before)).toEqual(serialized);
    expect(after).not.toBe(before);
    expect(after.pieces).not.toBe(before.pieces);
    expect(after.pieces[4]).not.toBe(before.pieces[4]);
    expect(after.pieces[4][3]).toBeNull();
    expect(after.pieces[3][3]).toMatchObject({ animal: 'dog', player: 'first' });
    expect(() => jungleRules.applyMove(before, { from: { row: 4, col: 3 }, to: { row: 6, col: 3 } }))
      .toThrow('Illegal move');
  });

  it('round-trips valid state with fresh rows and rejects malformed serialization', () => {
    const original = jungleRules.initialState();
    const restored = jungleRules.deserialize(jungleRules.serialize(original));
    expect(restored).toEqual(original);
    expect(restored.pieces).not.toBe(original.pieces);
    expect(restored.terrain).not.toBe(original.terrain);

    const valid = jungleRules.serialize(original) as { pieces: unknown; terrain: unknown; turn: unknown };
    const reorderedTerrain = structuredClone(valid) as typeof valid;
    const terrainRows = reorderedTerrain.terrain as Record<string, unknown>[][];
    terrainRows[0][3] = { owner: 'second', kind: 'den' };
    expect(jungleRules.deserialize(reorderedTerrain)).toEqual(original);
    expect(() => jungleRules.deserialize({ ...valid, turn: 'third' })).toThrow('Invalid Jungle');
    expect(() => jungleRules.deserialize({ ...valid, pieces: [] })).toThrow('Invalid Jungle');
    expect(() => jungleRules.deserialize({ ...valid, pieces: [[{ animal: 'dragon', player: 'first' }]] }))
      .toThrow('Invalid Jungle');
    expect(() => jungleRules.deserialize({ ...valid, terrain: [] })).toThrow('Invalid Jungle');
  });

  it('publishes Jungle as a built-in while preserving the unknown dynamic getter', () => {
    expect(getGameRules('jungle')).toBe(jungleRules);
  });
});

describe('Jungle NPC and evaluation', () => {
  it('values material, den distance, trapped pieces, and immediate capture threats symmetrically', () => {
    const favorable = state([
      first('elephant', 2, 3),
      first('cat', 1, 3),
      second('rat', 1, 2),
      second('cat', 8, 6),
    ]);
    expect(evaluateJungle(favorable, 'first')).toBeGreaterThan(0);
    expect(evaluateJungle(favorable, 'second')).toBe(-evaluateJungle(favorable, 'first'));
  });

  it('returns legal generated moves and honors the search deadline fallback', () => {
    let reachable = jungleRules.initialState();
    for (let index = 0; index < 100; index += 1) {
      if (jungleRules.result(reachable).status !== 'playing') reachable = jungleRules.initialState();
      const legal = jungleRules.legalMoves(reachable);
      const move = findNpcMove(jungleRules, reachable, {
        difficulty: 'practice', evaluate: evaluateJungle, seed: index,
      });
      expect(legal.some((candidate) => jungleRules.isSameMove(candidate, move))).toBe(true);
      reachable = jungleRules.applyMove(reachable, move);
    }

    let tick = 0;
    const deadlineState = jungleRules.initialState();
    const fallback = findNpcMove(jungleRules, deadlineState, {
      difficulty: 'expert',
      evaluate: () => { throw new Error('deadline should stop evaluation'); },
      now: () => (tick++ === 0 ? 0 : 1_501),
      deadlineMs: 1_500,
    });
    expect(jungleRules.legalMoves(deadlineState).some((move) => jungleRules.isSameMove(move, fallback)))
      .toBe(true);
  });
});

describe('Jungle lessons', () => {
  it('provides four named, linked stages with clear goals', () => {
    expect(LESSONS.jungle.map(({ id }) => id)).toEqual([
      'jungle-pieces', 'jungle-terrain', 'jungle-mini', 'jungle-full',
    ]);
    expect(LESSONS.jungle.map(({ nextLessonId }) => nextLessonId)).toEqual([
      'jungle-terrain', 'jungle-mini', 'jungle-full', undefined,
    ]);
    expect(LESSONS.jungle.every(({ goal }) => goal.length > 0)).toBe(true);
  });

  it('introduces all eight ranks and only completes the pieces lesson after a move', () => {
    const pieces = LESSONS.jungle.find(({ id }) => id === 'jungle-pieces')!;
    const animals = new Set(pieces.initialState.pieces.flat().flatMap((piece) => piece ? [piece.animal] : []));
    expect(animals).toEqual(new Set([
      'rat', 'cat', 'dog', 'wolf', 'leopard', 'tiger', 'lion', 'elephant',
    ]));
    expect(pieces.successPredicate(pieces.initialState)).toBe(false);
    const afterMove = jungleRules.applyMove(pieces.initialState, jungleRules.legalMoves(pieces.initialState)[0]);
    expect(pieces.successPredicate(afterMove)).toBe(true);
  });

  it('evaluates only the completed terrain move instead of accumulated displacement', () => {
    const terrain = LESSONS.jungle.find(({ id }) => id === 'jungle-terrain')!;
    const firstOrdinaryMove = {
      from: { row: 2, col: 1 }, to: { row: 2, col: 0 },
    };
    const afterFirstOrdinary = jungleRules.applyMove(terrain.initialState, firstOrdinaryMove);
    const replyMove = { from: { row: 5, col: 6 }, to: { row: 4, col: 6 } };
    const afterReply = jungleRules.applyMove(afterFirstOrdinary, replyMove);
    const secondOrdinaryMove = { from: { row: 2, col: 0 }, to: { row: 1, col: 0 } };
    const afterSecondOrdinary = jungleRules.applyMove(afterReply, secondOrdinaryMove);
    const waterMove = {
      from: { row: 3, col: 0 }, to: { row: 3, col: 1 },
    };
    const water = jungleRules.applyMove(terrain.initialState, waterMove);
    const lionJumpMove = {
      from: { row: 2, col: 1 }, to: { row: 6, col: 1 },
    };
    const jump = jungleRules.applyMove(terrain.initialState, lionJumpMove);
    const tigerJumpMove = {
      from: { row: 6, col: 5 }, to: { row: 2, col: 5 },
    };
    const tigerJump = jungleRules.applyMove(terrain.initialState, tigerJumpMove);

    expect(terrain.successMovePredicate).toBeDefined();
    expect(terrain.successPredicate(terrain.initialState)).toBe(false);
    expect(terrain.successMovePredicate!(terrain.initialState, firstOrdinaryMove, afterFirstOrdinary)).toBe(false);
    expect(terrain.successMovePredicate!(afterReply, secondOrdinaryMove, afterSecondOrdinary)).toBe(false);
    expect(terrain.successMovePredicate!(terrain.initialState, waterMove, water)).toBe(true);
    expect(terrain.successMovePredicate!(terrain.initialState, lionJumpMove, jump)).toBe(true);
    expect(terrain.successMovePredicate!(terrain.initialState, tigerJumpMove, tigerJump)).toBe(true);
  });

  it('uses only rat, elephant, lion and tiger in mini while keeping the official terrain', () => {
    const mini = LESSONS.jungle.find(({ id }) => id === 'jungle-mini');
    expect(mini).toBeDefined();
    const animals = new Set(mini?.initialState.pieces.flat().flatMap((piece) => piece ? [piece.animal] : []));
    expect(animals).toEqual(new Set(['rat', 'elephant', 'lion', 'tiger']));
    expect(mini?.initialState.terrain).toEqual(jungleRules.initialState().terrain);
    expect(hasMove(mini!.initialState, [3, 0], [3, 3])).toBe(true);
  });
});

describe('runtime game adapter boundary', () => {
  it('rejects a mismatched state and move with clear game-specific errors', () => {
    const adapter = gameAdapterFor('jungle');
    expect(() => adapter.rules.legalMoves(reversiRules.initialState()))
      .toThrow('Invalid jungle adapter state');
    expect(() => adapter.rules.applyMove(jungleRules.initialState(), { row: 2, col: 3 }))
      .toThrow('Invalid jungle adapter move');
  });

  it('guards evaluator, dimensions, lesson checks, and cell view-model generation', () => {
    const adapter = gameAdapterFor('jungle');
    const wrongState = reversiRules.initialState();
    const wrongSession = createSession(reversiRules, 'single');

    expect(() => adapter.evaluate(wrongState, 'first')).toThrow('Invalid jungle adapter state');
    expect(() => adapter.rows(wrongState)).toThrow('Invalid jungle adapter state');
    expect(() => adapter.cols(wrongState)).toThrow('Invalid jungle adapter state');
    expect(() => adapter.stateFitsLesson(wrongState)).toThrow('Invalid jungle adapter state');
    expect(() => adapter.cells(wrongSession, true)).toThrow('Invalid jungle adapter state');
  });
});
