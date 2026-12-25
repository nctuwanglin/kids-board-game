import { describe, expect, it } from 'vitest';
import { createDefaultAppData } from '../../src/core/storage/schema';
import {
  completeLesson,
  getCompletedLessons,
  getOpenGames,
  getUnlockedLessons,
} from '../../src/features/lessons/progress';

describe('lesson progress', () => {
  it('keeps all seven kingdoms open while unlocking only the first lesson in each game', () => {
    const data = createDefaultAppData();

    expect(getOpenGames(data)).toEqual(['morris', 'grape', 'reversi', 'jungle', 'checkers', 'xiangqi', 'chess']);
    expect(getUnlockedLessons(data, 'grape')).toEqual(['grape-pieces']);
    expect(getUnlockedLessons(data, 'reversi')).toEqual(['reversi-pieces']);
    expect(getUnlockedLessons(data, 'xiangqi')).toEqual(['xiangqi-pieces']);
  });

  it('immutably unlocks the next catalog lesson only after completing the current one', () => {
    const data = createDefaultAppData();

    const next = completeLesson(data, 'reversi-pieces');

    expect(next).not.toBe(data);
    expect(data.progress).toEqual({});
    expect(getCompletedLessons(next, 'reversi')).toEqual(['reversi-pieces']);
    expect(getUnlockedLessons(next, 'reversi')).toEqual([
      'reversi-pieces',
      'reversi-moves-4',
    ]);
  });

  it('is idempotent and rejects unknown or out-of-order lesson completion', () => {
    const data = createDefaultAppData();

    expect(completeLesson(data, 'not-a-lesson')).toBe(data);
    expect(completeLesson(data, 'reversi-mini-6')).toBe(data);

    const first = completeLesson(data, 'reversi-pieces');
    expect(completeLesson(first, 'reversi-pieces')).toBe(first);
    expect(completeLesson(first, 'chess-moves')).toBe(first);
  });

  it('salvages only the valid contiguous catalog prefix from damaged progress', () => {
    const data = createDefaultAppData();
    data.progress.reversi = {
      completedLessons: [
        'reversi-pieces',
        'unknown',
        'reversi-mini-6',
        'reversi-pieces',
      ],
      hintCount: 4,
    };

    expect(getCompletedLessons(data, 'reversi')).toEqual(['reversi-pieces']);
    expect(getUnlockedLessons(data, 'reversi')).toEqual([
      'reversi-pieces',
      'reversi-moves-4',
    ]);

    const completed = completeLesson(data, 'reversi-moves-4');
    expect(completed.progress.reversi).toEqual({
      completedLessons: ['reversi-pieces', 'reversi-moves-4'],
      hintCount: 4,
    });
  });

  it('isolates progress between games', () => {
    const data = completeLesson(createDefaultAppData(), 'chess-pieces');

    expect(getUnlockedLessons(data, 'chess')).toEqual(['chess-pieces', 'chess-moves']);
    expect(getUnlockedLessons(data, 'reversi')).toEqual(['reversi-pieces']);
  });
});
