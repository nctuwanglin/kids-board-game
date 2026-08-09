import { describe, expect, it } from 'vitest';
import {
  applyDifficultyRecommendation,
  appendGameSummary,
  currentDifficulty,
  recommendDifficulty,
} from '../../src/core/npc/difficulty';
import {
  createDefaultAppData,
  type AppDataV1,
  type GameSummary,
} from '../../src/core/storage/schema';

function summary(
  id: string,
  result: GameSummary['result'],
  hints: number,
  overrides: Partial<GameSummary> = {},
): GameSummary {
  return {
    id,
    gameId: 'reversi',
    mode: 'single',
    activity: { type: 'free' },
    result,
    hints,
    difficulty: 'thinking',
    completedAt: Number(id.replace(/\D/g, '')) || 0,
    ...overrides,
  };
}

function withSummaries(summaries: readonly GameSummary[]): AppDataV1 {
  const data = createDefaultAppData();
  data.gameSummaries = [...summaries];
  return data;
}

describe('adaptive NPC difficulty', () => {
  it('raises one level after two low-hint wins in the latest three eligible games', () => {
    const data = withSummaries([
      summary('g1', 'loss', 4),
      summary('g2', 'win', 1),
      summary('g3', 'win', 0),
    ]);

    expect(recommendDifficulty(data, 'reversi')).toBe('expert');
  });

  it('lowers one level after two high-hint losses in the latest three eligible games', () => {
    const data = withSummaries([
      summary('g1', 'win', 0),
      summary('g2', 'loss', 3),
      summary('g3', 'loss', 5),
    ]);

    expect(recommendDifficulty(data, 'reversi')).toBe('practice');
  });

  it('does not count wins with too many hints or losses with too few hints', () => {
    const data = withSummaries([
      summary('g1', 'win', 2),
      summary('g2', 'win', 0),
      summary('g3', 'loss', 2),
    ]);

    expect(recommendDifficulty(data, 'reversi')).toBe('thinking');
  });

  it('excludes draws, lessons and local games before selecting the latest three', () => {
    const data = withSummaries([
      summary('g1', 'win', 0),
      summary('g2', 'win', 1),
      summary('g3', 'draw', 0),
      summary('g4', 'loss', 5, { activity: { type: 'lesson', lessonId: 'reversi-pieces' } }),
      summary('g5', 'loss', 5, { mode: 'local-two-player' }),
    ]);

    expect(recommendDifficulty(data, 'reversi')).toBe('expert');
  });

  it('uses completedAt and id as a deterministic tie breaker and isolates games', () => {
    const data = withSummaries([
      summary('b', 'loss', 4, { completedAt: 20 }),
      summary('a', 'win', 0, { completedAt: 20 }),
      summary('old', 'loss', 4, { completedAt: 10 }),
      summary('c', 'win', 0, { completedAt: 20 }),
      summary('chess-1', 'loss', 4, { gameId: 'chess', completedAt: 30 }),
      summary('chess-2', 'loss', 4, { gameId: 'chess', completedAt: 31 }),
    ]);

    expect(recommendDifficulty(data, 'reversi')).toBe('expert');
    expect(recommendDifficulty(data, 'chess')).toBe('practice');
  });

  it('clamps at both ends and lets a manual parent setting completely bypass auto', () => {
    const wins = withSummaries([
      summary('g1', 'win', 0), summary('g2', 'win', 0), summary('g3', 'win', 0),
    ]);
    wins.autoDifficulty.reversi = { level: 'expert' };
    expect(recommendDifficulty(wins, 'reversi')).toBe('expert');

    const losses = withSummaries([
      summary('g1', 'loss', 3), summary('g2', 'loss', 3), summary('g3', 'loss', 3),
    ]);
    losses.autoDifficulty.reversi = { level: 'practice' };
    expect(recommendDifficulty(losses, 'reversi')).toBe('practice');

    losses.settings.npcDifficulty = 'expert';
    expect(recommendDifficulty(losses, 'reversi')).toBe('expert');
    expect(currentDifficulty(losses, 'reversi')).toBe('expert');
  });

  it('applies a recommendation once for one terminal summary', () => {
    const data = withSummaries([
      summary('g1', 'win', 0), summary('g2', 'win', 0), summary('g3', 'win', 0),
    ]);

    const once = applyDifficultyRecommendation(data, 'reversi', 'g3');
    const twice = applyDifficultyRecommendation(once, 'reversi', 'g3');

    expect(once.autoDifficulty.reversi).toEqual({ level: 'expert', evaluatedSummaryId: 'g3' });
    expect(twice).toBe(once);
  });

  it('appends summaries idempotently and bounds history without losing recent-three semantics', () => {
    let data = createDefaultAppData();
    for (let index = 0; index < 105; index += 1) {
      data = appendGameSummary(data, summary(`g${String(index).padStart(3, '0')}`, 'draw', 0, {
        completedAt: index,
      }));
    }

    expect(data.gameSummaries).toHaveLength(100);
    expect(data.gameSummaries[0]?.id).toBe('g005');
    expect(appendGameSummary(data, data.gameSummaries[99]!)).toBe(data);
  });
});
