import type { GameId, GameRules } from './types';

const gameRulesById = new Map<GameId, GameRules<unknown, unknown>>();

export function registerGame<S, M>(id: GameId, rules: GameRules<S, M>): void {
  if (gameRulesById.has(id)) {
    throw new Error(`Game already registered: ${id}`);
  }

  gameRulesById.set(id, rules as unknown as GameRules<unknown, unknown>);
}

export function getGameRules<S, M>(id: GameId): GameRules<S, M> | undefined {
  return gameRulesById.get(id) as GameRules<S, M> | undefined;
}
