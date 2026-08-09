import { describe, expect, expectTypeOf, it } from 'vitest';
import { getGameRules, registerGame } from '../../src/core/game/registry';
import {
  createSession,
  playMove,
  selectPosition,
  undoTurn,
  type GameSession,
} from '../../src/core/game/session';
import type { GameRules, Player, Position } from '../../src/core/game/types';
import { xiangqiRules } from '../../src/games/xiangqi/rules';

type LineMove = { from: number; to: number };
type LineState = { moves: readonly LineMove[]; turn: Player };
type WrongMove = { square: string };
type WrongState = { board: string };

function makeLineGameRules(): GameRules<LineState, LineMove> {
  return {
    id: 'chess',
    initialState: () => ({ moves: [], turn: 'first' }),
    currentPlayer: (state) => state.turn,
    legalMoves: (state) => state.turn === 'first'
      ? [{ from: 0, to: 1 }]
      : [{ from: 3, to: 2 }],
    isSameMove: (a, b) => a.from === b.from && a.to === b.to,
    applyMove: (state, move) => ({
      moves: [...state.moves, move],
      turn: state.turn === 'first' ? 'second' : 'first',
    }),
    result: () => ({ status: 'playing' }),
    serialize: (state) => state,
    deserialize: (value) => value as LineState,
    playerAt: (_state, position) => {
      if (position.row === 0 && (position.col === 0 || position.col === 1)) return 'first';
      if (position.row === 1 && position.col === 0) return 'second';
      return undefined;
    },
  };
}

describe('game session', () => {
  it('rejects illegal moves and undoes npc plus child moves together', () => {
    const rules = makeLineGameRules();
    let session = createSession(rules, 'single');

    const illegalMove = playMove(session, { from: 0, to: 2 });
    expect(illegalMove.accepted).toBe(false);
    expect(illegalMove.session.state).toEqual(session.state);

    session = playMove(session, { from: 0, to: 1 }).session;
    session = playMove(session, { from: 3, to: 2 }).session;

    expect(undoTurn(session).state).toEqual(rules.initialState());
  });

  it('undoes one move in local two-player mode', () => {
    const rules = makeLineGameRules();
    let session = createSession(rules, 'local-two-player');

    session = playMove(session, { from: 0, to: 1 }).session;

    expect(undoTurn(session).state).toEqual(rules.initialState());
  });

  it('undoes only the latest child move when a pass keeps first on turn', () => {
    const rules = makeLineGameRules();
    const beforeFirstChild: LineState = { moves: [], turn: 'first' };
    const beforeSecondChild: LineState = {
      moves: [{ from: 0, to: 1 }],
      turn: 'first',
    };
    const afterSecondChild: LineState = {
      moves: [{ from: 0, to: 1 }, { from: 0, to: 1 }],
      turn: 'second',
    };
    const session: GameSession<LineState, LineMove> = {
      ...createSession(rules, 'single'),
      state: afterSecondChild,
      history: [beforeFirstChild, beforeSecondChild],
    };

    expect(undoTurn(session).state).toEqual(beforeSecondChild);
    expect(undoTurn(session).history).toEqual([beforeFirstChild]);
  });

  it('undoes every NPC pass move back to the previous first-player turn', () => {
    const rules = makeLineGameRules();
    const beforeChild: LineState = { moves: [], turn: 'first' };
    const afterChild: LineState = { moves: [{ from: 0, to: 1 }], turn: 'second' };
    const afterFirstNpc: LineState = {
      moves: [{ from: 0, to: 1 }, { from: 3, to: 2 }],
      turn: 'second',
    };
    const afterSecondNpc: LineState = {
      moves: [{ from: 0, to: 1 }, { from: 3, to: 2 }, { from: 3, to: 2 }],
      turn: 'first',
    };
    const session: GameSession<LineState, LineMove> = {
      ...createSession(rules, 'single'),
      state: afterSecondNpc,
      history: [beforeChild, afterChild, afterFirstNpc],
    };

    expect(undoTurn(session).state).toEqual(beforeChild);
    expect(undoTurn(session).history).toEqual([]);
  });

  it('clears selection when selecting the same current-player piece', () => {
    const rules = makeLineGameRules();
    const session = createSession(rules, 'single');
    const selected = selectPosition(session, { row: 0, col: 0 });

    expect(selectPosition(selected, { row: 0, col: 0 }).selected).toBeNull();
  });

  it('replaces selection with another current-player piece', () => {
    const rules = makeLineGameRules();
    const session = selectPosition(createSession(rules, 'single'), { row: 0, col: 0 });

    expect(selectPosition(session, { row: 0, col: 1 }).selected).toEqual({ row: 0, col: 1 });
  });

  it('keeps selection when selecting an empty or opposing position', () => {
    const rules = makeLineGameRules();
    const selected = selectPosition(createSession(rules, 'single'), { row: 0, col: 0 });
    const emptyPosition: Position = { row: 2, col: 0 };
    const opposingPosition: Position = { row: 1, col: 0 };

    expect(selectPosition(selected, emptyPosition).selected).toEqual({ row: 0, col: 0 });
    expect(selectPosition(selected, opposingPosition).selected).toEqual({ row: 0, col: 0 });
  });
});

describe('game registry', () => {
  it('returns the production Xiangqi rules and rejects attempts to overwrite them', () => {
    const rules = makeLineGameRules();

    expect(getGameRules('xiangqi')).toBe(xiangqiRules);
    expectTypeOf(getGameRules('xiangqi')).toEqualTypeOf<GameRules<unknown, unknown> | undefined>();
    // @ts-expect-error Dynamic registry lookup cannot select arbitrary state and move types.
    getGameRules<WrongState, WrongMove>('xiangqi');
    expect(() => registerGame('xiangqi', rules)).toThrow('Game already registered: xiangqi');
  });
});
