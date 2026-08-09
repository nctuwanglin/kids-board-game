import {
  APP_DATA_VERSION,
  createDefaultAppData,
  recoverAppDataV1,
  validateAppDataV1,
  type AppDataV1,
} from './schema';
import { reconcileRewards } from '../../features/rewards/rewards';

export const APP_DATA_STORAGE_KEY = 'qiqi-forest:v1';
export const CLEAR_APP_DATA_CONFIRMATION = '確認清除且無法復原' as const;

const memoryValues = new Map<string, string>();
const memoryStorage: StorageAdapter = {
  getItem: (key) => memoryValues.get(key) ?? null,
  setItem: (key, value) => memoryValues.set(key, value),
  removeItem: (key) => memoryValues.delete(key),
};

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultStorageAdapter(): StorageAdapter {
  if (typeof window === 'undefined' || window.location.protocol === 'about:') return memoryStorage;
  try {
    return window.localStorage;
  } catch {
    return memoryStorage;
  }
}

export type SaveResult =
  | { ok: true }
  | {
    ok: false;
    code: 'storage-unavailable';
    reason: 'storage-unavailable';
    message: '遊戲可以繼續，但目前無法保存。';
    memoryCopy: AppDataV1;
  };

export type LoadResult = {
  data: AppDataV1;
  warning?: 'corrupt-data' | 'unsupported-version' | 'storage-unavailable';
  reconciled?: true;
};

export type ClearResult =
  | { ok: true }
  | { ok: false; reason: 'confirmation-required' | 'storage-unavailable' };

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

  const data = validateAppDataV1(parsed);
  if (data) return withReconciledRewards(data);

  const recovered = recoverAppDataV1(parsed);
  const warning = hasUnsupportedVersion(parsed) ? 'unsupported-version' : 'corrupt-data';
  const reconciled = reconcileRewards(recovered);
  return {
    data: reconciled,
    warning,
    ...(warning === 'corrupt-data' && reconciled !== recovered ? { reconciled: true } : {}),
  };
}

function withReconciledRewards(data: AppDataV1): LoadResult {
  const reconciled = reconcileRewards(data);
  return reconciled === data ? { data } : { data: reconciled, reconciled: true };
}

export function saveAppData(storage: StorageAdapter, data: AppDataV1): SaveResult {
  try {
    storage.setItem(APP_DATA_STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch {
    return {
      ok: false,
      code: 'storage-unavailable',
      reason: 'storage-unavailable',
      message: '遊戲可以繼續，但目前無法保存。',
      memoryCopy: data,
    };
  }
}

export function clearAppData(storage: StorageAdapter, confirmation?: string): ClearResult {
  if (confirmation !== CLEAR_APP_DATA_CONFIRMATION) {
    return { ok: false, reason: 'confirmation-required' };
  }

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
