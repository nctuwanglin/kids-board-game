import type { GameRules, Player } from '../game/types';

export type NpcDifficulty = 'practice' | 'thinking' | 'expert';

export interface NpcSearchOptions<S> {
  readonly difficulty: NpcDifficulty;
  readonly evaluate: (state: S, perspective: Player) => number;
  readonly now?: () => number;
  readonly deadlineMs?: number;
  readonly seed?: number;
}

type ScoredMove<M> = { readonly move: M; readonly score: number };

const TERMINAL_SCORE = 1_000_000_000;
const PRACTICE_SCORE_BAND = 8;
const MAX_DEPTH: Readonly<Record<NpcDifficulty, number>> = {
  practice: 1,
  thinking: 3,
  expert: 5,
};

class SearchDeadlineReached extends Error {}

function stableSeed(value: unknown): number {
  const serialized = JSON.stringify(value) ?? String(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function nextPseudoRandom(seed: number): number {
  let value = (seed + 0x6d2b79f5) | 0;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
}

function terminalScore(winner: Player | undefined, perspective: Player, ply: number): number {
  if (winner === undefined) return 0;
  return winner === perspective ? TERMINAL_SCORE - ply : -TERMINAL_SCORE + ply;
}

export function findNpcMove<S, M>(
  rules: GameRules<S, M>,
  state: S,
  options: NpcSearchOptions<S>,
): M {
  const legalMoves = [...rules.legalMoves(state)];
  if (legalMoves.length === 0) throw new Error('NPC cannot move: no legal moves');

  const now = options.now ?? (() => Date.now());
  const startedAt = now();
  const deadlineMs = Math.max(0, options.deadlineMs ?? 1_500);
  const perspective = rules.currentPlayer(state);
  const seed = options.seed ?? stableSeed(rules.serialize(state));
  let savedMove = legalMoves[0];

  const ensureWithinDeadline = (): void => {
    if (now() - startedAt >= deadlineMs) throw new SearchDeadlineReached();
  };

  const minimax = (
    candidateState: S,
    depthRemaining: number,
    alphaValue: number,
    betaValue: number,
    ply: number,
  ): number => {
    ensureWithinDeadline();
    const gameResult = rules.result(candidateState);
    if (gameResult.status !== 'playing') {
      return terminalScore(gameResult.winner, perspective, ply);
    }
    if (depthRemaining === 0) return options.evaluate(candidateState, perspective);

    const moves = rules.legalMoves(candidateState);
    if (moves.length === 0) return options.evaluate(candidateState, perspective);

    const maximize = rules.currentPlayer(candidateState) === perspective;
    let bestScore = maximize ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    let alpha = alphaValue;
    let beta = betaValue;

    for (const move of moves) {
      const score = minimax(
        rules.applyMove(candidateState, move),
        depthRemaining - 1,
        alpha,
        beta,
        ply + 1,
      );

      if (maximize) {
        bestScore = Math.max(bestScore, score);
        alpha = Math.max(alpha, bestScore);
      } else {
        bestScore = Math.min(bestScore, score);
        beta = Math.min(beta, bestScore);
      }
      if (beta <= alpha) break;
    }

    return bestScore;
  };

  try {
    for (let depth = 1; depth <= MAX_DEPTH[options.difficulty]; depth += 1) {
      ensureWithinDeadline();
      const scores: ScoredMove<M>[] = [];
      for (const move of legalMoves) {
        ensureWithinDeadline();
        const scoredMove = {
          move,
          score: minimax(
            rules.applyMove(state, move),
            depth - 1,
            Number.NEGATIVE_INFINITY,
            Number.POSITIVE_INFINITY,
            1,
          ),
        };
        scores.push(scoredMove);

        // A partial deeper pass has not seen every move, so it may only replace
        // the fallback while no depth has been searched in full.
        if (depth === 1) {
          savedMove = scores.reduce((best, candidate) => (
            candidate.score > best.score ? candidate : best
          )).move;
        }
      }

      const bestScore = Math.max(...scores.map(({ score }) => score));
      const scoreBand = options.difficulty === 'practice' ? PRACTICE_SCORE_BAND : 0;
      const candidates = scores.filter(({ score }) => score >= bestScore - scoreBand);
      const selectedIndex = options.difficulty === 'practice'
        ? Math.floor(nextPseudoRandom(seed) * candidates.length)
        : 0;
      savedMove = candidates[selectedIndex].move;
    }
  } catch (error) {
    if (!(error instanceof SearchDeadlineReached)) throw error;
    // Keep the choice from the last depth searched in full.
  }

  return savedMove;
}
