import {
  APP_DATA_VERSION,
  createDefaultAppData,
  validateAppDataV1,
  type AppDataV1,
} from './schema';

export const APP_DATA_STORAGE_KEY = 'qiqi-forest:v1';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: 'storage-unavailable'; memoryCopy: AppDataV1 };

export type LoadResult = {
  data: AppDataV1;
  warning?: 'corrupt-data' | 'unsupported-version' | 'storage-unavailable';
};

export type ClearResult =
  | { ok: true }
  | { ok: false; reason: 'storage-unavailable' };

export function loadAppData(storage: StorageAdapter): LoadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(APP_DATA_STORAGE_KEY);
  } catch {
    return { data: createDefaultAppData(), warning: 'storage-unavailable' };
  }

  if (raw === null) return { data: createDefaultAppData() };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { data: createDefaultAppData(), warning: 'corrupt-data' };
  }

  if (hasUnsupportedVersion(parsed)) {
    return { data: createDefaultAppData(), warning: 'unsupported-version' };
  }

  const data = validateAppDataV1(parsed);
  return data
    ? { data }
    : { data: createDefaultAppData(), warning: 'corrupt-data' };
}

export function saveAppData(storage: StorageAdapter, data: AppDataV1): SaveResult {
  try {
    storage.setItem(APP_DATA_STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return { ok: false, reason: 'storage-unavailable', memoryCopy: data };
  }
}

export function clearAppData(storage: StorageAdapter): ClearResult {
  try {
    storage.removeItem(APP_DATA_STORAGE_KEY);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'storage-unavailable' };
  }
}

function hasUnsupportedVersion(value: unknown): boolean {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && 'version' in value
    && value.version !== APP_DATA_VERSION;
}
