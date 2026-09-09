import { getGameRules } from '../../src/core/game/registry';
import type { GameId } from '../../src/core/game/types';
import { morrisRules, createMorrisState, evaluateMorris } from '../../src/games/morris/rules';
import { findNpcMove } from '../../src/core/npc/search';
import { createSession, playMove, undoTurn } from '../../src/core/game/session';
import { morrisLessons } from '../../src/games/morris/lessons';

it('registers morris with nine legal opening placements', () => {
  const rules = getGameRules('morris' as GameId);
  expect(rules).toBeDefined();
  expect(rules!.legalMoves(rules!.initialState())).toHaveLength(9);
});

const moving = () => createMorrisState(['first', 'first', null, 'second', null, 'first', 'second', 'second', null]);

it('places exactly three each before permitting movement, without mutating earlier states', () => {
  const initial = morrisRules.initialState();
  let state = initial;
  for (const to of [0, 3, 1, 6, 5, 7]) state = morrisRules.applyMove(state, { to });
  expect(state.board).toEqual(['first', 'first', null, 'second', null, 'first', 'second', 'second', null]);
  expect(initial.board).toEqual(Array(9).fill(null));
  expect(morrisRules.legalMoves(state)).toContainEqual({ from: 5, to: 2 });
  expect(() => morrisRules.applyMove(state, { to: 2 })).toThrow();
  expect(() => morrisRules.applyMove(morrisRules.applyMove(initial, { to: 0 }), { from: 0, to: 1 })).toThrow();
});

it('allows only connected adjacent empty points and own pieces', () => {
  const state = moving();
  for (const move of [{ from: 0, to: 2 }, { from: 1, to: 3 }, { from: 3, to: 4 }, { from: 0, to: 1 }, { from: 0, to: 8 }]) {
    expect(() => morrisRules.applyMove(state, move)).toThrow();
  }
  expect(morrisRules.applyMove(state, { from: 0, to: 4 }).board[4]).toBe('first');
});

it.each([[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]])('recognizes a line at %s,%s,%s', (a, b, c) => {
  const board = Array(9).fill(null);
  board[a] = board[b] = 'first';
  const opponents = Array.from({length: 9}, (_, i) => i).filter(i => ![a, b, c].includes(i)).slice(0, 2);
  opponents.forEach(i => { board[i] = 'second'; });
  const final = morrisRules.applyMove(createMorrisState(board), { to: c });
  expect(morrisRules.result(final)).toEqual({ status: 'win', winner: 'first' });
  expect(morrisRules.legalMoves(final)).toEqual([]);
});

it('wins by moving the third piece onto a line', () => {
  expect(morrisRules.result(morrisRules.applyMove(moving(), { from: 5, to: 2 }))).toEqual({ status: 'win', winner: 'first' });
});

it('draws on a third repetition including the player to move', () => {
  let state = createMorrisState(['first', 'second', 'first', 'second', null, 'second', 'first', null, null]);
  for (let n = 0; n < 2; n++) {
    for (const move of [{from: 6, to: 7}, {from: 5, to: 8}, {from: 7, to: 6}, {from: 8, to: 5}]) {
      state = morrisRules.applyMove(state, move);
    }
  }
  expect(morrisRules.result(state)).toEqual({status: 'draw'});
  expect(morrisRules.legalMoves(state)).toEqual([]);
});

it('permits the 100th move, then ends the game as a draw', () => {
  const state = moving();
  // A boundary fixture with 99 earlier plies and no repetitions of this position.
  state.trail = [...Array(99).fill('.........1'), state.trail[0]];
  expect(morrisRules.result(state).status).toBe('playing');
  const final = morrisRules.applyMove(state, {from: 0, to: 4});
  expect(morrisRules.result(final)).toEqual({status: 'draw'});
  expect(morrisRules.legalMoves(final)).toEqual([]);
});

it('validates and clones saved states', () => {
  const state = moving();
  const restored = morrisRules.deserialize(morrisRules.serialize(state));
  restored.board[0] = null;
  restored.trail.pop();
  expect(state.board[0]).toBe('first');
  expect(state.trail).toHaveLength(1);
  for (const bad of [null, {}, {...state, board: []}, {...state, turn: 'bad'}, {...state, trail: []}, {...state, board: Array(9).fill('first')}, {...state, trail: ['garbage']}]) {
    expect(() => morrisRules.deserialize(bad)).toThrow();
  }
});

it.each(['practice', 'thinking', 'expert'] as const)('NPC %s takes an immediate movement win', difficulty => {
  expect(findNpcMove(morrisRules, moving(), { difficulty, evaluate: evaluateMorris })).toEqual({from: 5, to: 2});
});

it('undo restores the placement state before the human/NPC pair', () => {
  const initial = createSession(morrisRules, 'single');
  const human = playMove(initial, {to: 0}).session;
  const npc = playMove(human, {to: 4}).session;
  expect(undoTurn(npc).state).toEqual(initial.state);
});

it('the thinking NPC blocks a placement that would win next turn', () => {
  const state = createMorrisState(['first', 'first', null, 'second', null, null, null, null, null], 'second');
  expect(findNpcMove(morrisRules, state, {difficulty: 'thinking', evaluate: evaluateMorris})).toEqual({to: 2});
});

it('each tutorial has an achievable goal and never succeeds without its required move', () => {
  const moves = [{to: 0}, {from: 0, to: 4}, {from: 5, to: 2}];
  for (let i = 0; i < 3; i++) {
    const lesson = morrisLessons[i];
    const before = lesson.initialState;
    expect(lesson.successPredicate(before)).toBe(false);
    expect(lesson.successMovePredicate(before, moves[i], before)).toBe(false);
    const after = morrisRules.applyMove(before, moves[i]);
    expect(lesson.successMovePredicate(before, moves[i], after)).toBe(true);
  }
  const full = morrisLessons[3];
  let state = full.initialState;
  for (const to of [0, 3, 1, 4]) state = morrisRules.applyMove(state, {to});
  expect(full.successMovePredicate(state, {to: 2}, morrisRules.applyMove(state, {to: 2}))).toBe(true);
});
