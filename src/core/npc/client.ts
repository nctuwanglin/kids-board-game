import type { NpcInput } from './engine';

export interface NpcWorkerPort {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

let requestSequence = 0;
function createWorker(): NpcWorkerPort {
  if (typeof Worker === 'undefined') throw new Error('請改用支援背景運算的瀏覽器，或返回地圖選擇雙人遊戲。');
  return new Worker(new URL('./worker.ts', import.meta.url), {type: 'module'});
}

export function startNpcRequest(input: NpcInput, factory = createWorker): {result: Promise<unknown>; cancel: () => void} {
  const requestId = ++requestSequence;
  let cancel = () => undefined as void;
  const result = new Promise<unknown>((resolve, reject) => {
    let worker: NpcWorkerPort | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const finish = (error?: Error, move?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
      }
      if (error) reject(error);
      else resolve(move);
    };
    cancel = () => finish(new DOMException('NPC request cancelled', 'AbortError'));
    try {
      worker = factory();
      worker.onmessage = ({data}) => {
        if (!data || typeof data !== 'object' || !Number.isSafeInteger(data.requestId)) {
          finish(new Error('NPC 回應格式錯誤'));
          return;
        }
        if (data.requestId !== requestId) return;
        if (typeof data.error === 'string') finish(new Error('NPC 運算失敗'));
        else if ('move' in data) finish(undefined, data.move);
        else finish(new Error('NPC 回應缺少落子'));
      };
      worker.onerror = () => finish(new Error('NPC 背景運算無法啟動'));
      worker.onmessageerror = () => finish(new Error('NPC 回應無法讀取'));
      timer = setTimeout(() => finish(new Error('NPC 運算逾時')), 5_000);
      worker.postMessage({...input, requestId});
    } catch (error) {
      finish(error instanceof Error ? error : new Error('NPC 背景運算無法啟動'));
    }
  });
  return {result, cancel: () => cancel()};
}
