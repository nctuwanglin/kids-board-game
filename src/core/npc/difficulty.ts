import type { GameId } from '../game/types';
import type { AppDataV1, GameSummary } from '../storage/schema';
import type { NpcDifficulty } from './search';

export const GAME_SUMMARY_HISTORY_LIMIT = 100;

const LEVELS: readonly NpcDifficulty[] = ['practice', 'thinking', 'expert'];

export function currentDifficulty(data: AppDataV1, gameId: GameId): NpcDifficulty {
  const setting = data.settings.npcDifficulty;
  if (setting !== 'auto') return setting;
  return data.autoDifficulty[gameId]?.level ?? 'thinking';
}

export function recommendDifficulty(data: AppDataV1, gameId: GameId): NpcDifficulty {
  const setting = data.settings.npcDifficulty;
  if (setting !== 'auto') return setting;

  const current = currentDifficulty(data, gameId);
  const recent = eligibleSummaries(data.gameSummaries, gameId).slice(-3);
  const lowHintWins = recent.filter(({ result, hints }) => result === 'win' && hints <= 1).length;
  const highHintLosses = recent.filter(({ result, hints }) => result === 'loss' && hints >= 3).length;

  if (lowHintWins >= 2) return shiftDifficulty(current, 1);
  if (highHintLosses >= 2) return shiftDifficulty(current, -1);
  return current;
}

export function applyDifficultyRecommendation(
  data: AppDataV1,
  gameId: GameId,
  summaryId: string,
): AppDataV1 {
  if (data.settings.npcDifficulty !== 'auto') return data;
  if (data.autoDifficulty[gameId]?.evaluatedSummaryId === summaryId) return data;
  const summary = data.gameSummaries.find((candidate) => candidate.id === summaryId);
  if (!summary || !isEligible(summary, gameId)) return data;

  return {
    ...data,
    autoDifficulty: {
      ...data.autoDifficulty,
      [gameId]: {
        level: recommendDifficulty(data, gameId),
        evaluatedSummaryId: summaryId,
      },
    },
  };
}

export function appendGameSummary(data: AppDataV1, summary: GameSummary): AppDataV1 {
  if (data.gameSummaries.some(({ id }) => id === summary.id)) return data;
  const gameSummaries = [...data.gameSummaries, summary]
    .sort(compareSummaries)
    .slice(-GAME_SUMMARY_HISTORY_LIMIT);
  return { ...data, gameSummaries };
}

function eligibleSummaries(
  summaries: readonly GameSummary[],
  gameId: GameId,
): GameSummary[] {
  return summaries
    .filter((summary) => isEligible(summary, gameId))
    .sort(compareSummaries);
}

function isEligible(summary: GameSummary, gameId: GameId): boolean {
  return summary.gameId === gameId
    && summary.mode === 'single'
    && summary.activity.type === 'free'
    && summary.result !== 'draw';
}

function compareSummaries(a: GameSummary, b: GameSummary): number {
  return a.completedAt - b.completedAt || a.id.localeCompare(b.id);
}

function shiftDifficulty(current: NpcDifficulty, amount: -1 | 1): NpcDifficulty {
  const index = LEVELS.indexOf(current);
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index + amount))];
}
