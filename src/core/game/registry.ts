import type { GameId, GameRules } from './types';
import { jungleRules } from '../../games/jungle/rules';
import { reversiRules } from '../../games/reversi/rules';

const gameRulesById = new Map<GameId, GameRules<unknown, unknown>>([
  ['jungle', jungleRules as unknown as GameRules<unknown, unknown>],
  ['reversi', reversiRules as unknown as GameRules<unknown, unknown>],
]);

export function registerGame<S, M>(id: GameId, rules: GameRules<S, M>): void {
  if (gameRulesById.has(id)) {
    throw new Error(`Game already registered: ${id}`);
  }

  gameRulesById.set(id, rules as unknown as GameRules<unknown, unknown>);
}

export function getGameRules(id: GameId): GameRules<unknown, unknown> | undefined {
  return gameRulesById.get(id);
}
