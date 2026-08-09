import type { GameMode, GameResult, GameRules, Position } from './types';

export interface GameSession<S, M> {
  rules: GameRules<S, M>;
  state: S;
  history: readonly S[];
  mode: GameMode;
  selected: Position | null;
  result: GameResult;
  lastError: string | null;
}

export type PlayMoveResult<S, M> = {
  accepted: boolean;
  session: GameSession<S, M>;
};

export function createSession<S, M>(rules: GameRules<S, M>, mode: GameMode): GameSession<S, M> {
  const state = rules.initialState();

  return {
    rules,
    state,
    history: [],
    mode,
    selected: null,
    result: rules.result(state),
    lastError: null,
  };
}

export function selectPosition<S, M>(session: GameSession<S, M>, position: Position): GameSession<S, M> {
  if (session.rules.playerAt(session.state, position) !== session.rules.currentPlayer(session.state)) {
    return session;
  }

  const isSelected = session.selected?.row === position.row && session.selected.col === position.col;

  return {
    ...session,
    selected: isSelected ? null : position,
  };
}

export function playMove<S, M>(session: GameSession<S, M>, move: M): PlayMoveResult<S, M> {
  const isLegal = session.rules.legalMoves(session.state).some((legalMove) => session.rules.isSameMove(legalMove, move));

  if (!isLegal) {
    return {
      accepted: false,
      session: {
        ...session,
        lastError: 'Illegal move',
      },
    };
  }

  const state = session.rules.applyMove(session.state, move);

  return {
    accepted: true,
    session: {
      ...session,
      state,
      history: [...session.history, session.state],
      selected: null,
      result: session.rules.result(state),
      lastError: null,
    },
  };
}

export function undoTurn<S, M>(session: GameSession<S, M>): GameSession<S, M> {
  const turnsToUndo = session.mode === 'single' ? 2 : 1;
  const stateIndex = Math.max(0, session.history.length - turnsToUndo);
  const state = session.history[stateIndex] ?? session.state;

  return {
    ...session,
    state,
    history: session.history.slice(0, stateIndex),
    selected: null,
    result: session.rules.result(state),
    lastError: null,
  };
}
