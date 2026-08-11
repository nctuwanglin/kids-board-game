import { describe, expect, it } from 'vitest';
import {
  CLEAR_APP_DATA_CONFIRMATION,
  clearAppData,
  loadAppData,
  saveAppData,
  type StorageAdapter,
} from '../../src/core/storage/store';
import type { AppDataV1 } from '../../src/core/storage/schema';

const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  removeCalls = 0;

  constructor(private value: string | null = null) {}

  getItem(key: string): string | null {
    return key === STORAGE_KEY ? this.value : null;
  }

  setItem(key: string, value: string): void {
    if (key === STORAGE_KEY) this.value = value;
  }

  removeItem(key: string): void {
    if (key === STORAGE_KEY) {
      this.removeCalls += 1;
      this.value = null;
    }
  }

  raw(): string | null {
    return this.value;
  }
}

class ThrowingStorage implements StorageAdapter {
  getItem(): string | null {
    throw new Error('Storage is blocked');
  }

  setItem(): void {
    const error = new Error('Quota exceeded');
    error.name = 'QuotaExceededError';
    throw error;
  }

  removeItem(): void {
    throw new Error('Storage is blocked');
  }
}

function makeAppData(): AppDataV1 {
  return {
    version: 1,
    child: { nickname: '奇奇', avatar: 'rabbit' },
    settings: {
      npcDifficulty: 'thinking',
      voice: true,
      sound: false,
      moveHints: true,
      restReminderMinutes: 15,
      rotateTwoPlayerBoard: true,
    },
    progress: {
      chess: { completedLessons: ['chess-piece-intro'], hintCount: 2 },
    },
    autoDifficulty: {
      chess: { level: 'expert', evaluatedSummaryId: 'game-1' },
    },
    gameSummaries: [{
      id: 'game-1',
      gameId: 'chess',
      mode: 'single',
      activity: { type: 'free' },
      result: 'win',
      hints: 1,
      difficulty: 'thinking',
      completedAt: 100,
    }],
    savedGames: { chess: { board: 'serialized-game-state' } },
    rewards: {
      unlocked: ['patient-acorn'],
      placements: { 'patient-acorn': { x: 0.25, y: 0.6 } },
    },
  };
}

describe('local app data storage', () => {
  it('round trips a validated copy of application data', () => {
    const storage = new MemoryStorage();
    const data = makeAppData();

    expect(saveAppData(storage, data)).toEqual({ ok: true });
    expect(loadAppData(storage)).toEqual({ data });
  });

  it('returns defaults for malformed data without deleting the source value', () => {
    const storage = new MemoryStorage('{broken');

    const result = loadAppData(storage);

    expect(result.data.version).toBe(1);
    expect(result.warning).toBe('corrupt-data');
    expect(storage.raw()).toBe('{broken');
  });

  it('returns defaults for an unsupported stored version without deleting it', () => {
    const storage = new MemoryStorage(JSON.stringify({ version: 2 }));

    const result = loadAppData(storage);

    expect(result.data.version).toBe(1);
    expect(result.warning).toBe('unsupported-version');
    expect(storage.raw()).toBe(JSON.stringify({ version: 2 }));
  });

  it('salvages independently valid fields from malformed V1 data', () => {
    const source = {
      version: 1,
      child: { nickname: '小兔', avatar: 'fox' },
      settings: { sound: false, voice: 'loud', npcDifficulty: 'expert' },
      progress: {
        chess: { completedLessons: ['chess-piece-intro'], hintCount: 3 },
        jungle: { completedLessons: ['jungle-intro'], hintCount: -1 },
      },
      savedGames: { chess: { board: 'saved' }, jungle: null },
      rewards: {
        unlocked: ['panda-leaf', 'panda-leaf', 'future-sticker', 42],
        placements: {
          'panda-leaf': { x: 20, y: -5 },
          'patient-acorn': { x: 0.5, y: 0.5 },
          'future-sticker': { x: 0.2, y: 0.3 },
          broken: { x: 'left', y: 10 },
        },
      },
    };
    const storage = new MemoryStorage(JSON.stringify(source));

    const result = loadAppData(storage);

    expect(result.warning).toBe('corrupt-data');
    expect(result.data.child).toEqual({ nickname: '小兔', avatar: 'rabbit' });
    expect(result.data.settings).toMatchObject({ sound: false, npcDifficulty: 'expert' });
    expect(result.data.progress).toEqual({
      chess: { completedLessons: ['chess-piece-intro'], hintCount: 3 },
    });
    expect(result.data.savedGames).toEqual({ chess: { board: 'saved' }, jungle: null });
    expect(result.data.rewards).toEqual({
      unlocked: ['panda-leaf'],
      placements: { 'panda-leaf': { x: 1, y: 0 } },
    });
    expect(storage.raw()).toBe(JSON.stringify(source));
  });

  it('salvages valid data from a foreign version without overwriting its raw value', () => {
    const source = {
      version: 2,
      child: { nickname: '森林兔', avatar: 'rabbit' },
      settings: { moveHints: false, restReminderMinutes: 0 },
      progress: { chess: { completedLessons: ['chess-piece-intro'], hintCount: 1 } },
      savedGames: { chess: { board: 'future-save' } },
      rewards: { unlocked: ['leaf-sticker', 'patient-acorn'], placements: {} },
    };
    const storage = new MemoryStorage(JSON.stringify(source));

    const result = loadAppData(storage);

    expect(result.warning).toBe('unsupported-version');
    expect(result.data.child.nickname).toBe('森林兔');
    expect(result.data.settings).toMatchObject({ moveHints: false, restReminderMinutes: 0 });
    expect(result.data.progress.chess).toEqual({ completedLessons: ['chess-piece-intro'], hintCount: 1 });
    expect(result.data.savedGames).toEqual({ chess: { board: 'future-save' } });
    expect(result.data.rewards.unlocked).toEqual(['patient-acorn']);
    expect(storage.raw()).toBe(JSON.stringify(source));
  });

  it.each([
    ['supported V1', 1, undefined],
    ['legacy recovery', 2, 'unsupported-version'],
  ] as const)('drops reserved saved-game keys from %s without changing the dictionary prototype', (
    _label,
    version,
    warning,
  ) => {
    const source = makeAppData() as unknown as Record<string, unknown>;
    source.version = version;
    source.savedGames = JSON.parse(`{
      "__proto__": { "polluted": true },
      "constructor": { "polluted": true },
      "prototype": { "polluted": true },
      "reversi:local-two-player:free": { "board": "safe-save" }
    }`);
    const result = loadAppData(new MemoryStorage(JSON.stringify(source)));

    expect(result.warning).toBe(warning);
    expect(Object.getPrototypeOf(result.data.savedGames)).toBe(Object.prototype);
    expect((result.data.savedGames as { polluted?: boolean }).polluted).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(result.data.savedGames).toEqual({
      'reversi:local-two-player:free': { board: 'safe-save' },
    });
  });

  it('migrates legacy V1 data that predates summaries and adaptive difficulty', () => {
    const legacy = makeAppData() as unknown as Record<string, unknown>;
    delete legacy.autoDifficulty;
    delete legacy.gameSummaries;
    const storage = new MemoryStorage(JSON.stringify(legacy));

    const result = loadAppData(storage);

    expect(result.warning).toBeUndefined();
    expect(result.data.autoDifficulty).toEqual({});
    expect(result.data.gameSummaries).toEqual([]);
    expect(result.data.progress.chess?.hintCount).toBe(2);
  });

  it('returns deterministic legacy reward reconciliation without writing during the read', () => {
    const legacy = makeAppData();
    legacy.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 0 };
    legacy.gameSummaries = [];
    legacy.rewards = { unlocked: [], placements: {} };
    const raw = JSON.stringify(legacy);
    const storage = new MemoryStorage(raw);

    const result = loadAppData(storage);

    expect(result.reconciled).toBe(true);
    expect(result.data.rewards.unlocked).toEqual(['panda-leaf']);
    expect(storage.raw()).toBe(raw);
  });

  it('salvages only valid summaries and adaptive levels from damaged V1 data', () => {
    const source = makeAppData() as unknown as Record<string, unknown>;
    source.autoDifficulty = {
      reversi: { level: 'practice', evaluatedSummaryId: 'r1' },
      chess: { level: 'impossible' },
    };
    source.gameSummaries = [
      {
        id: 'r1', gameId: 'reversi', mode: 'single', activity: { type: 'free' },
        result: 'loss', hints: 3, difficulty: 'thinking', completedAt: 20,
      },
      { id: 'broken', gameId: 'reversi', result: 'loss' },
    ];
    const storage = new MemoryStorage(JSON.stringify(source));

    const result = loadAppData(storage);

    expect(result.warning).toBe('corrupt-data');
    expect(result.data.autoDifficulty).toEqual({
      reversi: { level: 'practice', evaluatedSummaryId: 'r1' },
    });
    expect(result.data.gameSummaries.map(({ id }) => id)).toEqual(['r1']);
  });

  it('deduplicates damaged summary ids and restores deterministic time order', () => {
    const source = makeAppData();
    const original = source.gameSummaries[0]!;
    source.gameSummaries = [
      { ...original, id: 'late', completedAt: 30 },
      { ...original, id: 'early', completedAt: 10 },
      { ...original, id: 'late', completedAt: 40 },
    ];
    const storage = new MemoryStorage(JSON.stringify(source));

    const result = loadAppData(storage);

    expect(result.warning).toBe('corrupt-data');
    expect(result.data.gameSummaries.map(({ id, completedAt }) => ({ id, completedAt }))).toEqual([
      { id: 'early', completedAt: 10 },
      { id: 'late', completedAt: 30 },
    ]);
  });

  it('keeps an in-memory copy when browser storage throws', () => {
    const data = makeAppData();

    const result = saveAppData(new ThrowingStorage(), data);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('Expected a storage failure');
    expect(result.code).toBe('storage-unavailable');
    expect(result.reason).toBe('storage-unavailable');
    expect(result.message).toBe('遊戲可以繼續，但目前無法保存。');
    expect(result.memoryCopy).toEqual(data);
  });

  it('requires explicit confirmation before clearing stored application data', () => {
    const storage = new MemoryStorage(JSON.stringify(makeAppData()));

    expect(clearAppData(storage)).toEqual({ ok: false, reason: 'confirmation-required' });
    expect(storage.removeCalls).toBe(0);
    expect(storage.raw()).not.toBeNull();
  });

  it('clears the stored application data after exact confirmation', () => {
    const storage = new MemoryStorage(JSON.stringify(makeAppData()));

    expect(clearAppData(storage, CLEAR_APP_DATA_CONFIRMATION)).toEqual({ ok: true });
    expect(storage.removeCalls).toBe(1);
    expect(storage.raw()).toBeNull();
  });
});
