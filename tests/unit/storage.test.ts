import { describe, expect, it } from 'vitest';
import {
  clearAppData,
  loadAppData,
  saveAppData,
  type StorageAdapter,
} from '../../src/core/storage/store';
import type { AppDataV1 } from '../../src/core/storage/schema';

const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  constructor(private value: string | null = null) {}

  getItem(key: string): string | null {
    return key === STORAGE_KEY ? this.value : null;
  }

  setItem(key: string, value: string): void {
    if (key === STORAGE_KEY) this.value = value;
  }

  removeItem(key: string): void {
    if (key === STORAGE_KEY) this.value = null;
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
    savedGames: { chess: { board: 'serialized-game-state' } },
    rewards: {
      unlocked: ['acorn-sticker'],
      placements: { 'acorn-sticker': { x: 25, y: 60 } },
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

  it('keeps an in-memory copy when browser storage throws', () => {
    const data = makeAppData();

    const result = saveAppData(new ThrowingStorage(), data);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('Expected a storage failure');
    expect(result.reason).toBe('storage-unavailable');
    expect(result.memoryCopy).toEqual(data);
  });

  it('clears the stored application data and confirms the result', () => {
    const storage = new MemoryStorage(JSON.stringify(makeAppData()));

    expect(clearAppData(storage)).toEqual({ ok: true });
    expect(storage.raw()).toBeNull();
  });
});
