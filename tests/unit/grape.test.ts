import { grapeRules, evaluateGrape, GRAPES } from '../../src/games/grape/rules';
import { findNpcMove } from '../../src/core/npc/search';
import { createSession, playMove, undoTurn } from '../../src/core/game/session';
import { createDefaultAppData, validateAppDataV1 } from '../../src/core/storage/schema';

it('starts with 15 grapes arranged in five shrinking rows', () => {
  expect(grapeRules.initialState().remaining).toHaveLength(15);
  expect([0, 1, 2, 3, 4].map(row => GRAPES.filter(p => p.row === row).length)).toEqual([5, 4, 3, 2, 1]);
});

it('accepts one, two, or three contiguous grapes along every supported line', () => {
  const state = grapeRules.initialState();
  for (const take of [[0], [0, 1], [2, 1, 0], [0, 5, 9], [2, 6, 9], [2, 10, 14]]) {
    const next = grapeRules.applyMove(state, { take });
    expect(next.remaining).toHaveLength(15 - take.length);
    expect(next.turn).toBe('second');
  }
  expect(state.remaining).toHaveLength(15);
});

it('rejects empty, duplicated, four-grape, bent, and gapped selections', () => {
  for (const take of [[], [0, 0], [0, 1, 2, 3], [0, 1, 5], [0, 2], [15]]) {
    expect(() => grapeRules.applyMove(grapeRules.initialState(), { take })).toThrow();
  }
  expect(() => grapeRules.applyMove({ remaining: [0, 2], turn: 'first' }, { take: [0, 2] })).toThrow();
});

it('awards victory to the opponent of the player taking the last grape', () => {
  for (const turn of ['first', 'second'] as const) {
    const final = grapeRules.applyMove({ remaining: [0], turn }, { take: [0] });
    expect(grapeRules.result(final)).toEqual({ status: 'win', winner: turn === 'first' ? 'second' : 'first' });
    expect(grapeRules.legalMoves(final)).toEqual([]);
  }
});

it('validates saved states and isolates deserialized arrays', () => {
  const source = grapeRules.initialState();
  const restored = grapeRules.deserialize(grapeRules.serialize(source));
  restored.remaining.pop();
  expect(source.remaining).toHaveLength(15);
  for (const value of [null, {}, { remaining: [0, 0], turn: 'first' }, { remaining: [99], turn: 'first' }, { remaining: [1], turn: 'bad' }]) {
    expect(() => grapeRules.deserialize(value)).toThrow();
  }
});

it.each(['practice', 'thinking', 'expert'] as const)('NPC %s leaves the last grape for its opponent', difficulty => {
  const state = { remaining: [0, 1], turn: 'second' as const };
  const move = findNpcMove(grapeRules, state, { difficulty, evaluate: evaluateGrape });
  expect(move.take).toHaveLength(1);
});

it('undo restores both human and NPC moves in single-player mode', () => {
  const initial = createSession(grapeRules, 'single');
  const human = playMove(initial, { take: [0, 1] }).session;
  const npc = playMove(human, { take: [2] }).session;
  expect(undoTurn(npc).state).toEqual(initial.state);
});

it('preserves grape game summaries in the existing storage schema', () => {
  const data = createDefaultAppData();
  data.gameSummaries.push({ id: 'grape-test', gameId: 'grape', mode: 'single', activity: { type: 'free' }, result: 'win', hints: 0, difficulty: 'practice', completedAt: 1 });
  expect(validateAppDataV1(data)?.gameSummaries[0].gameId).toBe('grape');
});
