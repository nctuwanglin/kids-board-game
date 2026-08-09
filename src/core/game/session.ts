import type { GameMode, GameResult, GameRules, Player, Position } from './types';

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
  if (session.mode === 'single') return undoToPreviousPlayerTurn(session, 'first');
  return restoreHistoryState(session, session.history.length - 1);
}

export function undoToPreviousPlayerTurn<S, M>(
  session: GameSession<S, M>,
  player: Player,
): GameSession<S, M> {
  let stateIndex = session.history.length - 1;
  while (stateIndex >= 0
    && session.rules.currentPlayer(session.history[stateIndex]) !== player) {
    stateIndex -= 1;
  }
  return restoreHistoryState(session, stateIndex);
}

function restoreHistoryState<S, M>(
  session: GameSession<S, M>,
  stateIndex: number,
): GameSession<S, M> {
  if (stateIndex < 0) {
    return { ...session, selected: null, lastError: null };
  }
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
