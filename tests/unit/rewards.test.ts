import { describe, expect, it } from 'vitest';
import { createDefaultAppData } from '../../src/core/storage/schema';
import {
  REWARD_CATALOG,
  earnedRewards,
  placeReward,
  reconcileRewards,
  removePlacement,
} from '../../src/features/rewards/rewards';

describe('fixed story rewards', () => {
  it('awards every lesson and milestone from one explicit deterministic table', () => {
    const cases = [
      [{ type: 'lesson-complete', lessonId: 'morris-pieces' }, 'morris-seed'],
      [{ type: 'lesson-complete', lessonId: 'morris-step' }, 'morris-path'],
      [{ type: 'lesson-complete', lessonId: 'morris-line' }, 'morris-flower'],
      [{ type: 'lesson-complete', lessonId: 'morris-full' }, 'morris-garden'],
      [{ type: 'kingdom-complete', gameId: 'morris' }, 'morris-rabbit'],
      [{ type: 'lesson-complete', lessonId: 'grape-pieces' }, 'grape-first'],
      [{ type: 'lesson-complete', lessonId: 'grape-line' }, 'grape-line'],
      [{ type: 'lesson-complete', lessonId: 'grape-mini' }, 'grape-basket'],
      [{ type: 'lesson-complete', lessonId: 'grape-full' }, 'grape-garden'],
      [{ type: 'kingdom-complete', gameId: 'grape' }, 'grape-rabbit'],
      [{ type: 'lesson-complete', lessonId: 'reversi-pieces' }, 'panda-leaf'],
      [{ type: 'lesson-complete', lessonId: 'reversi-moves-4' }, 'bamboo-flip'],
      [{ type: 'lesson-complete', lessonId: 'reversi-mini-6' }, 'moon-disc'],
      [{ type: 'lesson-complete', lessonId: 'reversi-full-8' }, 'black-white-grove'],
      [{ type: 'lesson-complete', lessonId: 'jungle-pieces' }, 'lion-paw'],
      [{ type: 'lesson-complete', lessonId: 'jungle-terrain' }, 'river-pebble'],
      [{ type: 'lesson-complete', lessonId: 'jungle-mini' }, 'brave-grass'],
      [{ type: 'lesson-complete', lessonId: 'jungle-full' }, 'golden-den'],
      [{ type: 'lesson-complete', lessonId: 'checkers-pieces' }, 'rainbow-marble'],
      [{ type: 'lesson-complete', lessonId: 'checkers-step' }, 'frog-ripple'],
      [{ type: 'lesson-complete', lessonId: 'checkers-mini' }, 'lily-hop'],
      [{ type: 'lesson-complete', lessonId: 'checkers-full' }, 'star-pond'],
      [{ type: 'lesson-complete', lessonId: 'chess-pieces' }, 'owl-crown'],
      [{ type: 'lesson-complete', lessonId: 'chess-moves' }, 'knight-star'],
      [{ type: 'lesson-complete', lessonId: 'chess-mini' }, 'castle-shield'],
      [{ type: 'lesson-complete', lessonId: 'chess-full' }, 'royal-garden'],
      [{ type: 'lesson-complete', lessonId: 'xiangqi-pieces' }, 'bamboo-general'],
      [{ type: 'lesson-complete', lessonId: 'xiangqi-moves' }, 'horse-trail'],
      [{ type: 'lesson-complete', lessonId: 'xiangqi-mini' }, 'guardian-lantern'],
      [{ type: 'lesson-complete', lessonId: 'xiangqi-full' }, 'river-banner'],
      [{ type: 'first-independent-move' }, 'rabbit-footprint'],
      [{ type: 'first-completed-game' }, 'patient-acorn'],
      [{ type: 'kingdom-complete', gameId: 'xiangqi' }, 'elephant-scroll'],
      [{ type: 'kingdom-complete', gameId: 'chess' }, 'owl-tower'],
      [{ type: 'kingdom-complete', gameId: 'checkers' }, 'frog-rainbow'],
      [{ type: 'kingdom-complete', gameId: 'jungle' }, 'lion-medal'],
      [{ type: 'kingdom-complete', gameId: 'reversi' }, 'panda-bamboo'],
    ] as const;

    for (const [event, stickerId] of cases) {
      expect(earnedRewards(event, [])).toEqual([stickerId]);
    }
    expect(REWARD_CATALOG).toHaveLength(cases.length);
  });

  it('awards a fixed sticker once and never removes existing stickers', () => {
    const first = earnedRewards(
      { type: 'lesson-complete', lessonId: 'reversi-pieces' },
      ['patient-acorn'],
    );
    expect(first).toEqual(['patient-acorn', 'panda-leaf']);
    expect(earnedRewards(
      { type: 'lesson-complete', lessonId: 'reversi-pieces' },
      first,
    )).toBe(first);
  });

  it('keeps unknown events and lesson ids as a safe no-op', () => {
    const current = ['panda-leaf'];
    expect(earnedRewards({ type: 'lesson-complete', lessonId: 'future-lesson' }, current)).toBe(current);
    expect(earnedRewards({ type: 'future-event' }, current)).toBe(current);
  });

  it('publishes a child-friendly fixed catalog without fox, rarity or currency fields', () => {
    expect(new Set(REWARD_CATALOG.map(({ id }) => id)).size).toBe(REWARD_CATALOG.length);
    for (const sticker of REWARD_CATALOG) {
      expect(sticker.name).not.toBe('');
      expect(sticker.pictogram).not.toBe('');
      expect(sticker.source).not.toBe('');
      expect(sticker).not.toHaveProperty('rarity');
      expect(sticker).not.toHaveProperty('currency');
      expect(JSON.stringify(sticker)).not.toMatch(/fox|狐狸/i);
    }
  });
});

describe('treehouse placement data', () => {
  it('immutably places an unlocked known sticker with clamped normalized coordinates', () => {
    const data = createDefaultAppData();
    data.rewards.unlocked = ['panda-leaf', 'patient-acorn'];

    const placed = placeReward(data, 'panda-leaf', -0.25, 1.4);

    expect(placed).not.toBe(data);
    expect(placed.rewards).not.toBe(data.rewards);
    expect(placed.rewards.placements).toEqual({ 'panda-leaf': { x: 0, y: 1 } });
    expect(data.rewards.placements).toEqual({});
  });

  it('rejects locked, unknown and non-finite placements', () => {
    const data = createDefaultAppData();
    data.rewards.unlocked = ['panda-leaf'];

    expect(placeReward(data, 'patient-acorn', 0.5, 0.5)).toBe(data);
    expect(placeReward(data, 'future-sticker', 0.5, 0.5)).toBe(data);
    expect(placeReward(data, 'panda-leaf', Number.NaN, 0.5)).toBe(data);
    expect(placeReward(data, 'panda-leaf', 0.5, Number.POSITIVE_INFINITY)).toBe(data);
  });

  it('re-places one sticker without changing other placements', () => {
    const data = createDefaultAppData();
    data.rewards.unlocked = ['panda-leaf', 'patient-acorn'];
    data.rewards.placements = {
      'panda-leaf': { x: 0.1, y: 0.2 },
      'patient-acorn': { x: 0.8, y: 0.7 },
    };

    const replaced = placeReward(data, 'panda-leaf', 0.4, 0.6);

    expect(replaced.rewards.placements).toEqual({
      'panda-leaf': { x: 0.4, y: 0.6 },
      'patient-acorn': { x: 0.8, y: 0.7 },
    });
  });

  it('returns a placed sticker to the collection without losing its unlock', () => {
    const data = createDefaultAppData();
    data.rewards.unlocked = ['panda-leaf'];
    data.rewards.placements = { 'panda-leaf': { x: 0.5, y: 0.5 } };

    const removed = removePlacement(data, 'panda-leaf');

    expect(removed.rewards.unlocked).toEqual(['panda-leaf']);
    expect(removed.rewards.placements).toEqual({});
    expect(data.rewards.placements).toEqual({ 'panda-leaf': { x: 0.5, y: 0.5 } });
    expect(removePlacement(removed, 'panda-leaf')).toBe(removed);
  });
});

describe('legacy reward entitlement reconciliation', () => {
  it('derives a lesson sticker from one canonical completed lesson', () => {
    const data = createDefaultAppData();
    data.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 2 };

    const reconciled = reconcileRewards(data);

    expect(reconciled.rewards.unlocked).toEqual(['panda-leaf']);
    expect(data.rewards.unlocked).toEqual([]);
  });

  it('derives all four lesson stickers and the kingdom milestone in fixed catalog order', () => {
    const data = createDefaultAppData();
    data.progress.reversi = {
      completedLessons: [
        'reversi-pieces', 'reversi-moves-4', 'reversi-mini-6', 'reversi-full-8',
      ],
      hintCount: 0,
    };

    expect(reconcileRewards(data).rewards.unlocked).toEqual([
      'panda-leaf', 'bamboo-flip', 'moon-disc', 'black-white-grove', 'panda-bamboo',
    ]);
  });

  it('derives first-completed-game from a valid summary without guessing the first independent move', () => {
    const data = createDefaultAppData();
    data.gameSummaries = [{
      id: 'legacy-summary',
      gameId: 'chess',
      mode: 'local-two-player',
      activity: { type: 'free' },
      result: 'draw',
      hints: 0,
      difficulty: 'thinking',
      completedAt: 10,
    }];
    data.savedGames = {};

    expect(reconcileRewards(data).rewards.unlocked).toEqual(['patient-acorn']);
    expect(reconcileRewards(data).rewards.unlocked).not.toContain('rabbit-footprint');
  });

  it('preserves existing order and placements, appends missing ids, and becomes referentially idempotent', () => {
    const data = createDefaultAppData();
    data.progress.reversi = {
      completedLessons: ['reversi-pieces', 'reversi-moves-4'],
      hintCount: 0,
    };
    data.gameSummaries = [{
      id: 'legacy-summary',
      gameId: 'reversi',
      mode: 'single',
      activity: { type: 'free' },
      result: 'win',
      hints: 0,
      difficulty: 'practice',
      completedAt: 20,
    }];
    data.rewards.unlocked = ['patient-acorn', 'panda-leaf'];
    data.rewards.placements = { 'patient-acorn': { x: 0.2, y: 0.7 } };

    const reconciled = reconcileRewards(data);

    expect(reconciled.rewards.unlocked).toEqual([
      'patient-acorn', 'panda-leaf', 'bamboo-flip',
    ]);
    expect(reconciled.rewards.placements).toBe(data.rewards.placements);
    expect(reconcileRewards(reconciled)).toBe(reconciled);
  });

  it('uses only the canonical contiguous prefix from damaged lesson progress', () => {
    const data = createDefaultAppData();
    data.progress.reversi = {
      completedLessons: ['reversi-mini-6', 'reversi-pieces', 'future-lesson'],
      hintCount: 0,
    };
    data.progress.future = {
      completedLessons: ['reversi-pieces', 'reversi-moves-4'],
      hintCount: 0,
    };

    expect(reconcileRewards(data).rewards.unlocked).toEqual(['panda-leaf']);
  });
});
