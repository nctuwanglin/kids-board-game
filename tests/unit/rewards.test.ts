import { describe, expect, it } from 'vitest';
import { createDefaultAppData } from '../../src/core/storage/schema';
import {
  REWARD_CATALOG,
  earnedRewards,
  placeReward,
  removePlacement,
} from '../../src/features/rewards/rewards';

describe('fixed story rewards', () => {
  it('awards every lesson and milestone from one explicit deterministic table', () => {
    const cases = [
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
