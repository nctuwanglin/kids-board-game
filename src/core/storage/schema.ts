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
  savedGames: Record<string, unknown>;
  rewards: { unlocked: string[]; placements: Record<string, { x: number; y: number }> };
}

export const APP_DATA_VERSION = 1 as const;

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
  if (!isRecord(rewards) || !isStringArray(rewards.unlocked) || !isRecord(rewards.placements)) return undefined;

  const progress = readProgress(value.progress);
  const placements = readPlacements(rewards.placements);
  if (!progress || !placements) return undefined;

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
    savedGames: { ...value.savedGames },
    rewards: { unlocked: [...rewards.unlocked], placements },
  };
}

export function recoverAppDataV1(value: unknown): AppDataV1 {
  const data = createDefaultAppData();
  if (!isRecord(value)) return data;

  copyChild(value.child, data);
  copySettings(value.settings, data);
  copyProgress(value.progress, data);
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
  if (!isRecord(value)) return;
  Object.assign(target.savedGames, value);
}

function copyRewards(value: unknown, target: AppDataV1): void {
  if (!isRecord(value)) return;
  if (Array.isArray(value.unlocked)) {
    target.rewards.unlocked = value.unlocked.filter((item): item is string => typeof item === 'string');
  }
  if (!isRecord(value.placements)) return;
  for (const [rewardId, placement] of Object.entries(value.placements)) {
    if (!isRecord(placement) || !isFiniteNumber(placement.x) || !isFiniteNumber(placement.y)) continue;
    target.rewards.placements[rewardId] = { x: placement.x, y: placement.y };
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

function readPlacements(value: Record<string, unknown>): AppDataV1['rewards']['placements'] | undefined {
  const placements: AppDataV1['rewards']['placements'] = {};
  for (const [rewardId, placement] of Object.entries(value)) {
    if (!isRecord(placement) || !isFiniteNumber(placement.x) || !isFiniteNumber(placement.y)) return undefined;
    placements[rewardId] = { x: placement.x, y: placement.y };
  }
  return placements;
}

function isDifficulty(value: unknown): value is AppDataV1['settings']['npcDifficulty'] {
  return value === 'auto' || value === 'practice' || value === 'thinking' || value === 'expert';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNonNegativeNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
