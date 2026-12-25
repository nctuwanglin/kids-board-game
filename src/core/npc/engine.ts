import type { GameId, GameRules, Player } from '../game/types';
import { checkersHint, chessHint, xiangqiHint } from './hint';
import { findNpcMove, type NpcDifficulty } from './search';
import { xiangqiRules } from '../../games/xiangqi/rules';
import { evaluateXiangqi } from '../../games/xiangqi/evaluate';
import { chessRules } from '../../games/chess/rules';
import { evaluateChess } from '../../games/chess/evaluate';
import { checkersRules } from '../../games/checkers/rules';
import { evaluateCheckers } from '../../games/checkers/evaluate';
import { jungleRules } from '../../games/jungle/rules';
import { evaluateJungle } from '../../games/jungle/evaluate';
import { reversiRules } from '../../games/reversi/rules';
import { evaluateReversi } from '../../games/reversi/evaluate';
import { grapeRules, evaluateGrape } from '../../games/grape/rules';
import { morrisRules, evaluateMorris } from '../../games/morris/rules';

/** hint asks for a move to recommend to the child, not for the partner's own move. */
export type NpcInput = {gameId: GameId; state: unknown; difficulty: NpcDifficulty; hint?: boolean};
export type NpcRequest = NpcInput & {requestId: number};
export type NpcResponse = {requestId: number; move: unknown} | {requestId: number; error: string};

function engine<S, M>(rules: GameRules<S, M>, evaluate: (state: S, player: Player) => number) {
  return (state: unknown, difficulty: NpcDifficulty): unknown => (
    findNpcMove(rules, rules.deserialize(state), {difficulty, evaluate})
  );
}

// Pure game logic only: the Worker must not depend on React or board UI modules.
const engines = {
  xiangqi: engine(xiangqiRules, evaluateXiangqi),
  chess: engine(chessRules, evaluateChess),
  checkers: engine(checkersRules, evaluateCheckers),
  jungle: engine(jungleRules, evaluateJungle),
  reversi: engine(reversiRules, evaluateReversi),
  grape: engine(grapeRules, evaluateGrape),
  morris: engine(morrisRules, evaluateMorris),
};

const hints: Partial<Record<GameId, (state: unknown) => unknown>> = {
  checkers: (state) => checkersHint(checkersRules.deserialize(state)),
  chess: (state) => chessHint(chessRules.deserialize(state)),
  xiangqi: (state) => xiangqiHint(xiangqiRules.deserialize(state)),
};

export function computeNpcResponse(input: unknown): NpcResponse {
  let requestId = -1;
  try {
    if (!input || typeof input !== 'object') throw new Error('Invalid request');
    const request = input as Partial<NpcRequest>;
    if (!Number.isSafeInteger(request.requestId) || request.requestId! < 0) throw new Error('Invalid request ID');
    requestId = request.requestId!;
    if (!request.gameId || !Object.prototype.hasOwnProperty.call(engines, request.gameId)) throw new Error('Unknown game');
    if (!['practice', 'thinking', 'expert'].includes(request.difficulty ?? '')) throw new Error('Unknown difficulty');
    const hint = request.hint ? hints[request.gameId] : undefined;
    return {requestId, move: hint ? hint(request.state) : engines[request.gameId](request.state, request.difficulty!)};
  } catch {
    return {requestId, error: 'NPC 無法完成運算'};
  }
}
