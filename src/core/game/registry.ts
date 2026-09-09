import type { GameId, GameRules } from './types';
import { morrisRules } from '../../games/morris/rules';
import { grapeRules } from '../../games/grape/rules';
import { jungleRules } from '../../games/jungle/rules';
import { reversiRules } from '../../games/reversi/rules';
import { checkersRules } from '../../games/checkers/rules';
import { chessRules } from '../../games/chess/rules';
import { xiangqiRules } from '../../games/xiangqi/rules';

const gameRulesById = new Map<GameId, GameRules<unknown, unknown>>([
  ['morris', morrisRules as unknown as GameRules<unknown, unknown>],
  ['grape', grapeRules as unknown as GameRules<unknown, unknown>],
  ['xiangqi', xiangqiRules as unknown as GameRules<unknown, unknown>],
  ['chess', chessRules as unknown as GameRules<unknown, unknown>],
  ['checkers', checkersRules as unknown as GameRules<unknown, unknown>],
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
