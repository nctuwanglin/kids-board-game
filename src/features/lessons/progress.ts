import { GAME_CATALOG } from '../../app/gameCatalog';
import type { GameId } from '../../core/game/types';
import type { AppDataV1 } from '../../core/storage/schema';
import { LESSONS, type GameLessonId } from './catalog';

const GAME_IDS: readonly GameId[] = GAME_CATALOG.map(({ id }) => id);

export function getOpenGames(_data: AppDataV1): readonly GameId[] {
  return [...GAME_IDS];
}

export function getCompletedLessons(data: AppDataV1, gameId: GameId): GameLessonId[] {
  const stored = new Set(data.progress[gameId]?.completedLessons ?? []);
  const completed: GameLessonId[] = [];
  for (const lessonId of lessonIdsFor(gameId)) {
    if (!stored.has(lessonId)) break;
    completed.push(lessonId);
  }
  return completed;
}

export function getUnlockedLessons(data: AppDataV1, gameId: GameId): GameLessonId[] {
  const lessonIds = lessonIdsFor(gameId);
  const completedCount = getCompletedLessons(data, gameId).length;
  return lessonIds.slice(0, Math.min(completedCount + 1, lessonIds.length));
}

export function completeLesson(data: AppDataV1, lessonId: string): AppDataV1 {
  const location = findLesson(lessonId);
  if (!location) return data;

  const completed = getCompletedLessons(data, location.gameId);
  if (completed.includes(location.lessonId)) return data;
  if (location.index !== completed.length) return data;

  const current = data.progress[location.gameId] ?? { completedLessons: [], hintCount: 0 };
  return {
    ...data,
    progress: {
      ...data.progress,
      [location.gameId]: {
        ...current,
        completedLessons: [...completed, location.lessonId],
      },
    },
  };
}

function findLesson(lessonId: string): {
  gameId: GameId;
  lessonId: GameLessonId;
  index: number;
} | undefined {
  for (const gameId of GAME_IDS) {
    const lessonIds = lessonIdsFor(gameId);
    const index = lessonIds.indexOf(lessonId as GameLessonId);
    if (index >= 0) return { gameId, lessonId: lessonIds[index], index };
  }
  return undefined;
}

function lessonIdsFor(gameId: GameId): GameLessonId[] {
  switch (gameId) {
    case 'morris': return LESSONS.morris.map(({ id }) => id);
    case 'grape': return LESSONS.grape.map(({ id }) => id);
    case 'xiangqi': return LESSONS.xiangqi.map(({ id }) => id);
    case 'chess': return LESSONS.chess.map(({ id }) => id);
    case 'checkers': return LESSONS.checkers.map(({ id }) => id);
    case 'jungle': return LESSONS.jungle.map(({ id }) => id);
    case 'reversi': return LESSONS.reversi.map(({ id }) => id);
  }
}
