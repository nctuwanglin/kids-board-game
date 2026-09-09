import type { GameId, GameMode } from '../game/types';
import type { NpcDifficulty } from '../npc/search';
import { clampCoordinate, isKnownRewardId } from '../../features/rewards/rewards';

export interface GameSummary {
  id: string;
  gameId: GameId;
  mode: GameMode;
  activity: { type: 'free' } | { type: 'lesson'; lessonId: string };
  result: 'win' | 'loss' | 'draw';
  hints: number;
  difficulty: NpcDifficulty;
  completedAt: number;
}

export interface AutoDifficultyState {
  level: NpcDifficulty;
  evaluatedSummaryId?: string;
}

export interface AppDataV1 {
  version: 1;
  child: { nickname: string; avatar: 'rabbit' };
  settings: {
    npcDifficulty: 'auto' | 'practice' | 'thinking' | 'expert';
    voice: boolean;
    sound: boolean;
    moveHints: boolean;
    restReminderMinutes: 15 | 0;
    rotateTwoPlayerBoard: boolean;
  };
  progress: Record<string, { completedLessons: string[]; hintCount: number }>;
  autoDifficulty: Partial<Record<GameId, AutoDifficultyState>>;
  gameSummaries: GameSummary[];
  savedGames: Record<string, unknown>;
  rewards: { unlocked: string[]; placements: Record<string, { x: number; y: number }> };
}

export const APP_DATA_VERSION = 1 as const;
const RESERVED_DICTIONARY_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function createDefaultAppData(): AppDataV1 {
  return {
    version: APP_DATA_VERSION,
    child: { nickname: '', avatar: 'rabbit' },
    settings: {
      npcDifficulty: 'auto',
      voice: true,
      sound: true,
      moveHints: true,
      restReminderMinutes: 15,
      rotateTwoPlayerBoard: false,
    },
    progress: {},
    autoDifficulty: {},
    gameSummaries: [],
    savedGames: {},
    rewards: { unlocked: [], placements: {} },
  };
}

export function validateAppDataV1(value: unknown): AppDataV1 | undefined {
  if (!isRecord(value) || value.version !== APP_DATA_VERSION) return undefined;

  const child = value.child;
  const settings = value.settings;
  const rewards = value.rewards;
  if (!isRecord(child) || typeof child.nickname !== 'string' || child.avatar !== 'rabbit') return undefined;
  if (!isRecord(settings) || !isDifficulty(settings.npcDifficulty)
    || typeof settings.voice !== 'boolean'
    || typeof settings.sound !== 'boolean'
    || typeof settings.moveHints !== 'boolean'
    || (settings.restReminderMinutes !== 0 && settings.restReminderMinutes !== 15)
    || typeof settings.rotateTwoPlayerBoard !== 'boolean') return undefined;
  if (!isRecord(value.progress) || !isRecord(value.savedGames)) return undefined;
  if (!isRecord(rewards)) return undefined;

  const progress = readProgress(value.progress);
  const normalizedRewards = readRewards(rewards);
  const autoDifficulty = value.autoDifficulty === undefined
    ? {} : readAutoDifficulty(value.autoDifficulty);
  const gameSummaries = value.gameSummaries === undefined
    ? [] : readGameSummaries(value.gameSummaries);
  if (!progress || !normalizedRewards || !autoDifficulty || !gameSummaries) return undefined;

  return {
    version: APP_DATA_VERSION,
    child: { nickname: child.nickname, avatar: 'rabbit' },
    settings: {
      npcDifficulty: settings.npcDifficulty,
      voice: settings.voice,
      sound: settings.sound,
      moveHints: settings.moveHints,
      restReminderMinutes: settings.restReminderMinutes,
      rotateTwoPlayerBoard: settings.rotateTwoPlayerBoard,
    },
    progress,
    autoDifficulty,
    gameSummaries,
    savedGames: safeSavedGames(value.savedGames),
    rewards: normalizedRewards,
  };
}

export function recoverAppDataV1(value: unknown): AppDataV1 {
  const data = createDefaultAppData();
  if (!isRecord(value)) return data;

  copyChild(value.child, data);
  copySettings(value.settings, data);
  copyProgress(value.progress, data);
  copyAutoDifficulty(value.autoDifficulty, data);
  copyGameSummaries(value.gameSummaries, data);
  copySavedGames(value.savedGames, data);
  copyRewards(value.rewards, data);
  return data;
}

function copyChild(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  if (typeof value.nickname === 'string') target.child.nickname = value.nickname;
  if (value.avatar === 'rabbit') target.child.avatar = 'rabbit';
}

function copySettings(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  if (isDifficulty(value.npcDifficulty)) target.settings.npcDifficulty = value.npcDifficulty;
  if (typeof value.voice === 'boolean') target.settings.voice = value.voice;
  if (typeof value.sound === 'boolean') target.settings.sound = value.sound;
  if (typeof value.moveHints === 'boolean') target.settings.moveHints = value.moveHints;
  if (value.restReminderMinutes === 0 || value.restReminderMinutes === 15) {
    target.settings.restReminderMinutes = value.restReminderMinutes;
  }
  if (typeof value.rotateTwoPlayerBoard === 'boolean') {
    target.settings.rotateTwoPlayerBoard = value.rotateTwoPlayerBoard;
  }
}

function copyProgress(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  for (const [gameId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || !isStringArray(entry.completedLessons) || !isNonNegativeNumber(entry.hintCount)) {
      continue;
    }
    target.progress[gameId] = { completedLessons: [...entry.completedLessons], hintCount: entry.hintCount };
  }
}

function copySavedGames(value: unknown, target: AppDataV1): void {
  Object.assign(target.savedGames, safeSavedGames(value));
}

function safeSavedGames(value: unknown): Record<string, unknown> {
  const savedGames: Record<string, unknown> = {};
  if (!isRecord(value)) return savedGames;
  for (const [key, savedGame] of Object.entries(value)) {
    if (!RESERVED_DICTIONARY_KEYS.has(key)) savedGames[key] = savedGame;
  }
  return savedGames;
}

function copyAutoDifficulty(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  for (const [gameId, entry] of Object.entries(value)) {
    if (!isGameId(gameId) || !isRecord(entry) || !isNpcDifficulty(entry.level)
      || (entry.evaluatedSummaryId !== undefined && typeof entry.evaluatedSummaryId !== 'string')) {
      continue;
    }
    target.autoDifficulty[gameId] = {
      level: entry.level,
      ...(typeof entry.evaluatedSummaryId === 'string'
        ? { evaluatedSummaryId: entry.evaluatedSummaryId }
        : {}),
    };
  }
}

function copyGameSummaries(value: unknown, target: AppDataV1): void {
  if (!Array.isArray(value)) return;
  const seen = new Set<string>();
  target.gameSummaries = value
    .map(readGameSummary)
    .filter((summary): summary is GameSummary => summary !== undefined)
    .sort(compareGameSummaries)
    .filter(({ id }) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(-100);
}

function copyRewards(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  if (Array.isArray(value.unlocked)) {
    const seen = new Set<string>();
    target.rewards.unlocked = value.unlocked.filter((item): item is string => {
      if (typeof item !== 'string' || !isKnownRewardId(item) || seen.has(item)) return false;
      seen.add(item);
      return true;
    });
  }
  if (!isRecord(value.placements)) return;
  for (const [rewardId, placement] of Object.entries(value.placements)) {
    if (!target.rewards.unlocked.includes(rewardId) || !isKnownRewardId(rewardId)
      || !isRecord(placement) || !isFiniteNumber(placement.x) || !isFiniteNumber(placement.y)) continue;
    target.rewards.placements[rewardId] = {
      x: clampCoordinate(placement.x),
      y: clampCoordinate(placement.y),
    };
  }
}

function readProgress(value: Record<string, unknown>): AppDataV1['progress'] | undefined {
  const progress: AppDataV1['progress'] = {};
  for (const [gameId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || !isStringArray(entry.completedLessons) || !isNonNegativeNumber(entry.hintCount)) {
      return undefined;
    }
    progress[gameId] = { completedLessons: [...entry.completedLessons], hintCount: entry.hintCount };
  }
  return progress;
}

function readRewards(value: Record<string, unknown>): AppDataV1['rewards'] | undefined {
  if (!isStringArray(value.unlocked) || !isRecord(value.placements)) return undefined;
  if (new Set(value.unlocked).size !== value.unlocked.length
    || value.unlocked.some((id) => !isKnownRewardId(id))) return undefined;
  const placements: AppDataV1['rewards']['placements'] = {};
  for (const [rewardId, placement] of Object.entries(value.placements)) {
    if (!isKnownRewardId(rewardId) || !value.unlocked.includes(rewardId)
      || !isRecord(placement) || !isNormalizedCoordinate(placement.x)
      || !isNormalizedCoordinate(placement.y)) return undefined;
    placements[rewardId] = { x: placement.x, y: placement.y };
  }
  return { unlocked: [...value.unlocked], placements };
}

function readAutoDifficulty(value: unknown): AppDataV1['autoDifficulty'] | undefined {
  if (!isRecord(value)) return undefined;
  const result: AppDataV1['autoDifficulty'] = {};
  for (const [gameId, entry] of Object.entries(value)) {
    if (!isGameId(gameId) || !isRecord(entry) || !isNpcDifficulty(entry.level)
      || (entry.evaluatedSummaryId !== undefined && typeof entry.evaluatedSummaryId !== 'string')) {
      return undefined;
    }
    result[gameId] = {
      level: entry.level,
      ...(typeof entry.evaluatedSummaryId === 'string'
        ? { evaluatedSummaryId: entry.evaluatedSummaryId }
        : {}),
    };
  }
  return result;
}

function readGameSummaries(value: unknown): GameSummary[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const summaries: GameSummary[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const summary = readGameSummary(entry);
    if (!summary || seen.has(summary.id)) return undefined;
    seen.add(summary.id);
    summaries.push(summary);
  }
  return summaries.sort(compareGameSummaries).slice(-100);
}

function readGameSummary(value: unknown): GameSummary | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || !isGameId(value.gameId)
    || !isGameMode(value.mode) || !isSummaryActivity(value.activity)
    || !isSummaryResult(value.result) || !isNonNegativeInteger(value.hints)
    || !isNpcDifficulty(value.difficulty) || !isNonNegativeNumber(value.completedAt)) {
    return undefined;
  }
  return {
    id: value.id,
    gameId: value.gameId,
    mode: value.mode,
    activity: value.activity.type === 'free'
      ? { type: 'free' }
      : { type: 'lesson', lessonId: value.activity.lessonId },
    result: value.result,
    hints: value.hints,
    difficulty: value.difficulty,
    completedAt: value.completedAt,
  };
}

function compareGameSummaries(a: GameSummary, b: GameSummary): number {
  return a.completedAt - b.completedAt || a.id.localeCompare(b.id);
}

function isDifficulty(value: unknown): value is AppDataV1['settings']['npcDifficulty'] {
  return value === 'auto' || value === 'practice' || value === 'thinking' || value === 'expert';
}

function isNpcDifficulty(value: unknown): value is NpcDifficulty {
  return value === 'practice' || value === 'thinking' || value === 'expert';
}

function isGameId(value: unknown): value is GameId {
  return value === 'xiangqi' || value === 'chess' || value === 'checkers'
    || value === 'jungle' || value === 'reversi' || value === 'grape' || value === 'morris';
}

function isGameMode(value: unknown): value is GameMode {
  return value === 'single' || value === 'local-two-player';
}

function isSummaryResult(value: unknown): value is GameSummary['result'] {
  return value === 'win' || value === 'loss' || value === 'draw';
}

function isSummaryActivity(value: unknown): value is GameSummary['activity'] {
  return isRecord(value) && (value.type === 'free'
    || (value.type === 'lesson' && typeof value.lessonId === 'string'));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isNonNegativeNumber(value) && Number.isInteger(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNormalizedCoordinate(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
