import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../src/app/App';
import type { PwaRegistrar, PwaRegistrationCallbacks } from '../../src/core/pwa/registration';

class MemoryStorage {
  values = new Map<string, string>();
  getItem(k: string) { return this.values.get(k) ?? null; }
  setItem(k: string, v: string) { this.values.set(k, v); }
  removeItem(k: string) { this.values.delete(k); }
}

function setup(update = vi.fn(async () => undefined)) {
  let callbacks!: PwaRegistrationCallbacks;
  const registerPwa: PwaRegistrar = cb => { callbacks = cb; return () => undefined; };
  const storage = new MemoryStorage();
  const view = render(<App storage={storage} registerPwa={registerPwa} />);
  act(() => callbacks.onUpdateReady(update));
  return {callbacks, update, storage, ...view};
}
function enterUpdate() {
  fireEvent.click(screen.getByRole('button', {name: '前往更新'}));
  const gate = screen.getByRole('button', {name: '進入家長專區'});
  fireEvent.keyDown(gate, {key: 'Enter'});
  act(() => vi.advanceTimersByTime(3000));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('shows an actionable map reminder, but keeps update behind the parent gate', () => {
  setup();
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toHaveTextContent('有新版本');
  expect(screen.queryByRole('button', {name: '立即更新'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: '前往更新'}));
  expect(screen.getByRole('button', {name: '進入家長專區'})).toBeVisible();
});

it('reminds again after returning to the map, and also after ten minutes', () => {
  setup();
  fireEvent.click(screen.getByRole('button', {name: '稍後提醒'}));
  expect(screen.queryByRole('status', {name: '森林版本提醒'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: /我的樹屋/}));
  fireEvent.click(screen.getByRole('button', {name: '回森林地圖'}));
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: '稍後提醒'}));
  act(() => vi.advanceTimersByTime(10 * 60 * 1000));
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toBeVisible();
});

it('does not show the reminder or trigger an update during a game', () => {
  const {callbacks, update} = setup();
  fireEvent.click(screen.getByRole('button', {name: /三子花園/}));
  fireEvent.click(screen.getByRole('button', {name: '兩個人輪流玩'}));
  fireEvent.click(screen.getByRole('button', {name: /三子棋自由對局/}));
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  act(() => callbacks.onUpdateReady(update));
  expect(screen.queryByRole('status', {name: '森林版本提醒'})).not.toBeInTheDocument();
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  expect(update).not.toHaveBeenCalled();
});

it('shows updating until actual activation, prevents duplicate requests, and preserves saved data', async () => {
  const {callbacks, update, storage} = setup();
  storage.setItem('unrelated-preference', 'keep');
  enterUpdate();
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  expect(screen.getByRole('button', {name: '更新中…'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button', {name: '更新中…'}));
  await act(async () => { await Promise.resolve(); });
  expect(update).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('更新已準備好，下次開啟時生效。')).not.toBeInTheDocument();
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
  expect(screen.getByText(/關閉所有琪琪森林分頁/)).toBeVisible();
  expect(storage.getItem('unrelated-preference')).toBe('keep');
});

it('retains a retry action when an update rejects and succeeds on a later attempt', async () => {
  const {callbacks} = setup(vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(undefined));
  enterUpdate();
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  await act(async () => { await Promise.resolve(); });
  expect(screen.getByRole('button', {name: '重新嘗試'})).toBeEnabled();
  expect(within(screen.getByRole('status', {name: '離線與更新狀態'})).getByText(/更新未完成/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: '重新嘗試'}));
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
});

it('offers retry when activation never arrives, and accepts a late activation', () => {
  const {callbacks} = setup();
  enterUpdate();
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  act(() => vi.advanceTimersByTime(30000));
  expect(screen.getByRole('button', {name: '重新嘗試'})).toBeEnabled();
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
});

it('does not let an offline-ready callback hide a pending update', () => {
  const {callbacks} = setup();
  act(() => callbacks.onOfflineReady());
  expect(screen.getByRole('button', {name: '前往更新'})).toBeVisible();
});

it('ignores stale rejections after a retry and after successful activation', async () => {
  let rejectFirst!: (reason: Error) => void;
  let rejectSecond!: (reason: Error) => void;
  const update = vi.fn()
    .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectFirst = reject; }))
    .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectSecond = reject; }));
  const {callbacks} = setup(update);
  enterUpdate();
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  act(() => vi.advanceTimersByTime(30000));
  fireEvent.click(screen.getByRole('button', {name: '重新嘗試'}));
  await act(async () => { rejectFirst(new Error('late first failure')); });
  expect(screen.getByRole('button', {name: '更新中…'})).toBeDisabled();
  act(() => callbacks.onUpdatePrepared());
  await act(async () => { rejectSecond(new Error('late second failure')); });
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
  expect(screen.queryByRole('button', {name: '重新嘗試'})).not.toBeInTheDocument();
});
