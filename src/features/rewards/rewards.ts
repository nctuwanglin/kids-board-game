import type { GameId } from '../../core/game/types';
import type { AppDataV1 } from '../../core/storage/schema';
import { GAME_CATALOG } from '../../app/gameCatalog';
import type { GameLessonId } from '../lessons/catalog';
import { getCompletedLessons } from '../lessons/progress';

export type RewardKingdom = GameId | 'forest';

export interface StoryReward {
  readonly id: string;
  readonly name: string;
  readonly pictogram: string;
  readonly source: string;
  readonly kingdom: RewardKingdom;
}

export const REWARD_CATALOG: readonly StoryReward[] = [
  { id: 'morris-seed', name: '連線小種子', pictogram: '🌱', source: '完成三子落子小教室', kingdom: 'morris' },
  { id: 'morris-path', name: '花園小步道', pictogram: '🐾', source: '完成沿線走一步', kingdom: 'morris' },
  { id: 'morris-flower', name: '三朵連線花', pictogram: '🌷', source: '完成三子連線挑戰', kingdom: 'morris' },
  { id: 'morris-garden', name: '連線小花園', pictogram: '🌼', source: '完成三子棋完整對局課', kingdom: 'morris' },
  { id: 'morris-rabbit', name: '三子花園嚮導', pictogram: '🐰', source: '完成三子花園四堂課', kingdom: 'morris' },
  { id: 'grape-first', name: '第一顆葡萄', pictogram: '🍇', source: '完成葡萄數數站', kingdom: 'grape' },
  { id: 'grape-line', name: '直線小星星', pictogram: '✨', source: '完成直線葡萄小教室', kingdom: 'grape' },
  { id: 'grape-basket', name: '葡萄小籃', pictogram: '🧺', source: '完成六顆葡萄迷你局', kingdom: 'grape' },
  { id: 'grape-garden', name: '豐收小園', pictogram: '🌿', source: '完成葡萄棋完整對局課', kingdom: 'grape' },
  { id: 'grape-rabbit', name: '葡萄小園嚮導', pictogram: '🐰', source: '完成葡萄小園四堂課', kingdom: 'grape' },
  { id: 'bamboo-general', name: '竹林小將', pictogram: '🎋', source: '完成七子竹林認識站', kingdom: 'xiangqi' },
  { id: 'horse-trail', name: '小馬足跡', pictogram: '🐴', source: '完成車馬炮走法小教室', kingdom: 'xiangqi' },
  { id: 'guardian-lantern', name: '守護燈籠', pictogram: '🏮', source: '完成護帥迷你棋局', kingdom: 'xiangqi' },
  { id: 'river-banner', name: '楚河旗幟', pictogram: '🚩', source: '完成象棋完整對局課', kingdom: 'xiangqi' },
  { id: 'owl-crown', name: '貓頭鷹王冠', pictogram: '👑', source: '完成城堡棋子認識站', kingdom: 'chess' },
  { id: 'knight-star', name: '騎士星星', pictogram: '⭐', source: '完成三種走法小教室', kingdom: 'chess' },
  { id: 'castle-shield', name: '城堡盾牌', pictogram: '🛡️', source: '完成守護國王迷你局', kingdom: 'chess' },
  { id: 'royal-garden', name: '皇家花園', pictogram: '🌷', source: '完成西洋棋完整對局課', kingdom: 'chess' },
  { id: 'rainbow-marble', name: '彩虹玻璃珠', pictogram: '🔴', source: '完成彩色玻璃珠認識站', kingdom: 'checkers' },
  { id: 'frog-ripple', name: '青蛙水波', pictogram: '💧', source: '完成相鄰水波小教室', kingdom: 'checkers' },
  { id: 'lily-hop', name: '睡蓮跳跳', pictogram: '🪷', source: '完成六珠連跳池塘', kingdom: 'checkers' },
  { id: 'star-pond', name: '星星池塘', pictogram: '🌟', source: '完成跳棋完整對局課', kingdom: 'checkers' },
  { id: 'lion-paw', name: '獅子腳印', pictogram: '🐾', source: '完成八獸認識站', kingdom: 'jungle' },
  { id: 'river-pebble', name: '河流小石', pictogram: '🪨', source: '完成地形與跳河小教室', kingdom: 'jungle' },
  { id: 'brave-grass', name: '勇氣草葉', pictogram: '🌿', source: '完成四獸迷你對局', kingdom: 'jungle' },
  { id: 'golden-den', name: '金色獸穴', pictogram: '🏕️', source: '完成鬥獸棋完整對局課', kingdom: 'jungle' },
  { id: 'panda-leaf', name: '熊貓竹葉', pictogram: '🍃', source: '完成黑白棋子認識站', kingdom: 'reversi' },
  { id: 'bamboo-flip', name: '翻面竹片', pictogram: '🎍', source: '完成黑白棋移動小教室', kingdom: 'reversi' },
  { id: 'moon-disc', name: '月亮圓棋', pictogram: '🌙', source: '完成黑白棋迷你對局', kingdom: 'reversi' },
  { id: 'black-white-grove', name: '黑白樹林', pictogram: '☯️', source: '完成黑白棋完整對局課', kingdom: 'reversi' },
  { id: 'rabbit-footprint', name: '小兔子第一步', pictogram: '🐰', source: '第一次在自由對局自己走棋', kingdom: 'forest' },
  { id: 'patient-acorn', name: '耐心橡果', pictogram: '🌰', source: '第一次耐心完成棋局', kingdom: 'forest' },
  { id: 'elephant-scroll', name: '大象竹簡', pictogram: '📜', source: '完成將軍竹林四堂課', kingdom: 'xiangqi' },
  { id: 'owl-tower', name: '貓頭鷹高塔', pictogram: '🏰', source: '完成城堡山谷四堂課', kingdom: 'chess' },
  { id: 'frog-rainbow', name: '青蛙彩虹', pictogram: '🌈', source: '完成彩虹池塘四堂課', kingdom: 'checkers' },
  { id: 'lion-medal', name: '獅子勇氣章', pictogram: '🏅', source: '完成勇者草原四堂課', kingdom: 'jungle' },
  { id: 'panda-bamboo', name: '熊貓竹林', pictogram: '🐼', source: '完成黑白竹谷四堂課', kingdom: 'reversi' },
] as const;

const KNOWN_REWARD_IDS = new Set(REWARD_CATALOG.map(({ id }) => id));

const LESSON_REWARDS: Readonly<Record<GameLessonId, string>> = {
  'morris-pieces': 'morris-seed',
  'morris-step': 'morris-path',
  'morris-line': 'morris-flower',
  'morris-full': 'morris-garden',
  'grape-pieces': 'grape-first',
  'grape-line': 'grape-line',
  'grape-mini': 'grape-basket',
  'grape-full': 'grape-garden',
  'xiangqi-pieces': 'bamboo-general',
  'xiangqi-moves': 'horse-trail',
  'xiangqi-mini': 'guardian-lantern',
  'xiangqi-full': 'river-banner',
  'chess-pieces': 'owl-crown',
  'chess-moves': 'knight-star',
  'chess-mini': 'castle-shield',
  'chess-full': 'royal-garden',
  'checkers-pieces': 'rainbow-marble',
  'checkers-step': 'frog-ripple',
  'checkers-mini': 'lily-hop',
  'checkers-full': 'star-pond',
  'jungle-pieces': 'lion-paw',
  'jungle-terrain': 'river-pebble',
  'jungle-mini': 'brave-grass',
  'jungle-full': 'golden-den',
  'reversi-pieces': 'panda-leaf',
  'reversi-moves-4': 'bamboo-flip',
  'reversi-mini-6': 'moon-disc',
  'reversi-full-8': 'black-white-grove',
};

const KINGDOM_REWARDS: Readonly<Record<GameId, string>> = {
  morris: 'morris-rabbit',
  grape: 'grape-rabbit',
  xiangqi: 'elephant-scroll',
  chess: 'owl-tower',
  checkers: 'frog-rainbow',
  jungle: 'lion-medal',
  reversi: 'panda-bamboo',
};

export type RewardEvent =
  | { readonly type: 'lesson-complete'; readonly lessonId: string }
  | { readonly type: 'first-independent-move' }
  | { readonly type: 'first-completed-game' }
  | { readonly type: 'kingdom-complete'; readonly gameId: GameId };

export function isKnownRewardId(id: string): boolean {
  return KNOWN_REWARD_IDS.has(id);
}

export function rewardById(id: string): StoryReward | undefined {
  return REWARD_CATALOG.find((reward) => reward.id === id);
}

export function earnedRewards(event: RewardEvent | { readonly type: string }, current: string[]): string[] {
  const rewardId = rewardForEvent(event);
  if (!rewardId || current.includes(rewardId)) return current;
  return [...current, rewardId];
}

function rewardForEvent(event: RewardEvent | { readonly type: string }): string | undefined {
  if (event.type === 'first-independent-move') return 'rabbit-footprint';
  if (event.type === 'first-completed-game') return 'patient-acorn';
  if (event.type === 'lesson-complete' && 'lessonId' in event && typeof event.lessonId === 'string') {
    return LESSON_REWARDS[event.lessonId as GameLessonId];
  }
  if (event.type === 'kingdom-complete' && 'gameId' in event && typeof event.gameId === 'string') {
    return KINGDOM_REWARDS[event.gameId as GameId];
  }
  return undefined;
}

export function placeReward(data: AppDataV1, id: string, x: number, y: number): AppDataV1 {
  if (!isKnownRewardId(id) || !data.rewards.unlocked.includes(id)
    || !Number.isFinite(x) || !Number.isFinite(y)) return data;
  const placement = { x: clampCoordinate(x), y: clampCoordinate(y) };
  const current = data.rewards.placements[id];
  if (current?.x === placement.x && current.y === placement.y) return data;
  return {
    ...data,
    rewards: {
      ...data.rewards,
      placements: { ...data.rewards.placements, [id]: placement },
    },
  };
}

export function removePlacement(data: AppDataV1, id: string): AppDataV1 {
  if (!(id in data.rewards.placements)) return data;
  const placements = { ...data.rewards.placements };
  delete placements[id];
  return { ...data, rewards: { ...data.rewards, placements } };
}

export function reconcileRewards(data: AppDataV1): AppDataV1 {
  const entitled = new Set<string>();
  for (const { id: gameId } of GAME_CATALOG) {
    const completedLessons = getCompletedLessons(data, gameId);
    for (const lessonId of completedLessons) entitled.add(LESSON_REWARDS[lessonId]);
    if (completedLessons.length === 4) entitled.add(KINGDOM_REWARDS[gameId]);
  }
  if (data.gameSummaries.length > 0) entitled.add('patient-acorn');

  const current = new Set(data.rewards.unlocked);
  const missing = REWARD_CATALOG
    .map(({ id }) => id)
    .filter((id) => entitled.has(id) && !current.has(id));
  if (missing.length === 0) return data;
  return {
    ...data,
    rewards: {
      unlocked: [...data.rewards.unlocked, ...missing],
      placements: data.rewards.placements,
    },
  };
}

export function clampCoordinate(value: number): number {
  return Math.min(1, Math.max(0, value));
}
