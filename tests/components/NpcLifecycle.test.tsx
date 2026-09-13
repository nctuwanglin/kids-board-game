import { act, fireEvent, render, screen } from '@testing-library/react';
import { GameScreen } from '../../src/features/play/GameScreen';
import { computeNpcResponse, type NpcRequest } from '../../src/core/npc/engine';
import { createDefaultAppData } from '../../src/core/storage/schema';

class DelayedWorker {
  static instances: DelayedWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  request!: NpcRequest;
  stopped = false;
  constructor() { DelayedWorker.instances.push(this); }
  postMessage(request: NpcRequest) { this.request = request; }
  terminate() { this.stopped = true; }
  answer() { this.onmessage?.({data: computeNpcResponse(this.request)} as MessageEvent); }
}
const memory = () => {
  const values = new Map<string, string>();
  return {getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => { values.delete(k); }};
};
function start() {
  const storage = memory();
  const onExit = vi.fn();
  const view = render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} onExit={onExit} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  act(() => vi.advanceTimersByTime(250));
  return {...view, storage, onExit};
}
beforeEach(() => { vi.useFakeTimers(); DelayedWorker.instances = []; vi.stubGlobal('Worker', DelayedWorker); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('keeps a pending NPC turn locked, yet exit cancels it and ignores queued results', async () => {
  const {storage, onExit} = start();
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();
  const worker = DelayedWorker.instances[0];
  const queued = worker.onmessage!;
  fireEvent.click(screen.getByRole('button', {name: /回森林地圖/}));
  const saved = storage.getItem('qiqi-forest:v1');
  await act(async () => { queued({data: computeNpcResponse(worker.request)} as MessageEvent); });
  expect(onExit).toHaveBeenCalledTimes(1);
  expect(worker.stopped).toBe(true);
  expect(storage.getItem('qiqi-forest:v1')).toBe(saved);
});

it('turns a timed-out turn into a retry and applies the new result once', async () => {
  start();
  await act(async () => { vi.advanceTimersByTime(5_000); });
  expect(screen.getByRole('button', {name: '再試一次'})).toBeEnabled();
  expect(screen.queryByText('森林夥伴正在想')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: '再試一次'}));
  act(() => vi.advanceTimersByTime(250));
  const worker = DelayedWorker.instances[1];
  await act(async () => { worker.answer(); });
  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  expect(screen.queryByRole('button', {name: '再試一次'})).not.toBeInTheDocument();
  expect(worker.stopped).toBe(true);
});

it('restart during a running search prevents late moves from changing the new game', async () => {
  start();
  const worker = DelayedWorker.instances[0];
  const queued = worker.onmessage!;
  fireEvent.click(screen.getByRole('button', {name: '暫停'}));
  fireEvent.click(screen.getByRole('button', {name: '重新開始'}));
  await act(async () => { queued({data: computeNpcResponse(worker.request)} as MessageEvent); });
  expect(worker.stopped).toBe(true);
  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(2);
  expect(screen.getAllByLabelText(/白棋$/)).toHaveLength(2);
});

it('pause cancels running work and resume starts from the same board', async () => {
  const {unmount} = start();
  const worker = DelayedWorker.instances[0];
  fireEvent.click(screen.getByRole('button', {name: '暫停'}));
  expect(worker.stopped).toBe(true);
  fireEvent.click(screen.getByRole('button', {name: '繼續玩'}));
  act(() => vi.advanceTimersByTime(250));
  expect(DelayedWorker.instances[1].request.state).toEqual(worker.request.state);
  unmount();
  expect(DelayedWorker.instances[1].stopped).toBe(true);
});

it('rejects illegal returned moves and leaves the game available for retry', async () => {
  start();
  const worker = DelayedWorker.instances[0];
  await act(async () => {
    worker.onmessage?.({data: {requestId: worker.request.requestId, move: {row: -10, col: -10}}} as MessageEvent);
  });
  expect(screen.getByRole('button', {name: '再試一次'})).toBeVisible();
  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(4);
});

it('does not start workers for local two-player play', () => {
  render(<GameScreen mode="local-two-player" npcDifficulty="practice" data={createDefaultAppData()} storage={memory()} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  act(() => vi.advanceTimersByTime(10_000));
  expect(DelayedWorker.instances).toHaveLength(0);
});

it('unsupported browsers can exit and do not run a synchronous fallback', async () => {
  vi.stubGlobal('Worker', undefined);
  start();
  await act(async () => { await Promise.resolve(); });
  expect(screen.getByText(/支援背景運算的瀏覽器/)).toBeVisible();
  expect(screen.getByRole('button', {name: /回森林地圖/})).toBeEnabled();
  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(4);
});
