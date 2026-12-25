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
  const reload = vi.fn();
  const view = render(<App storage={storage} registerPwa={registerPwa} reloadPage={reload} />);
  return {callbacks, update, storage, reload, ...view};
}
function openParentArea() {
  fireEvent.click(screen.getByRole('button', {name: '家長專區'}));
  const gate = screen.getByRole('button', {name: '進入家長專區'});
  fireEvent.keyDown(gate, {key: 'Enter'});
  act(() => vi.advanceTimersByTime(3000));
}
function openGame() {
  fireEvent.click(screen.getByRole('button', {name: /三子花園/}));
  fireEvent.click(screen.getByRole('button', {name: '兩個人輪流玩'}));
  fireEvent.click(screen.getByRole('button', {name: /三子棋自由對局/}));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('changes release by itself on the map, once, and keeps saved data', async () => {
  const {callbacks, update, storage, reload} = setup();
  storage.setItem('unrelated-preference', 'keep');
  await act(async () => callbacks.onUpdateReady(update));
  expect(update).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toHaveTextContent('森林正在更新中');
  expect(reload).not.toHaveBeenCalled();
  act(() => callbacks.onUpdatePrepared());
  expect(reload).toHaveBeenCalledTimes(1);
  expect(storage.getItem('unrelated-preference')).toBe('keep');
});

it('never interrupts a game, and changes release on the way back to the map', async () => {
  const {callbacks, update, reload} = setup();
  openGame();
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  act(() => callbacks.onUpdateReady(update));
  expect(screen.queryByRole('status', {name: '森林版本提醒'})).not.toBeInTheDocument();
  expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName(/紅圈/);
  expect(update).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole('button', {name: /回森林地圖/})); });
  expect(update).toHaveBeenCalledTimes(1);
  act(() => callbacks.onUpdatePrepared());
  expect(reload).toHaveBeenCalledTimes(1);
});

it('waits for the map when another page has already activated the release', () => {
  const {callbacks, reload} = setup();
  openGame();
  act(() => callbacks.onUpdatePrepared());
  expect(reload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: /回森林地圖/}));
  expect(reload).toHaveBeenCalledTimes(1);
});

it('shows a failed update on the map, and reminds again after ten minutes', async () => {
  const {callbacks} = setup();
  await act(async () => callbacks.onUpdateReady(vi.fn().mockRejectedValue(new Error('network'))));
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toHaveTextContent('更新還沒完成');
  fireEvent.click(screen.getByRole('button', {name: '稍後提醒'}));
  expect(screen.queryByRole('status', {name: '森林版本提醒'})).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(10 * 60 * 1000));
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toBeVisible();
});

it('shows updating in the parent area until actual activation and prevents duplicate requests', async () => {
  const {callbacks, update} = setup();
  openParentArea();
  act(() => callbacks.onUpdateReady(update));
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  expect(screen.getByRole('button', {name: '更新中…'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button', {name: '更新中…'}));
  await act(async () => { await Promise.resolve(); });
  expect(update).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('更新已準備好，下次開啟時生效。')).not.toBeInTheDocument();
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
});

it('retains a retry action when an update rejects and succeeds on a later attempt', async () => {
  const {callbacks} = setup();
  openParentArea();
  act(() => callbacks.onUpdateReady(vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(undefined)));
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  await act(async () => { await Promise.resolve(); });
  expect(screen.getByRole('button', {name: '重新嘗試'})).toBeEnabled();
  expect(within(screen.getByRole('status', {name: '離線與更新狀態'})).getByText(/更新未完成/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', {name: '重新嘗試'}));
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
});

it('offers retry when activation never arrives, and accepts a late activation', () => {
  const {callbacks, update} = setup();
  openParentArea();
  act(() => callbacks.onUpdateReady(update));
  fireEvent.click(screen.getByRole('button', {name: '立即更新'}));
  act(() => vi.advanceTimersByTime(30000));
  expect(screen.getByRole('button', {name: '重新嘗試'})).toBeEnabled();
  act(() => callbacks.onUpdatePrepared());
  expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
});

it('does not let an offline-ready callback hide a pending update', () => {
  const {callbacks, update} = setup();
  act(() => callbacks.onUpdateReady(update));
  act(() => callbacks.onOfflineReady());
  expect(screen.getByRole('status', {name: '森林版本提醒'})).toHaveTextContent('森林正在更新中');
});

it('ignores stale rejections after a retry and after successful activation', async () => {
  let rejectFirst!: (reason: Error) => void;
  let rejectSecond!: (reason: Error) => void;
  const update = vi.fn()
    .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectFirst = reject; }))
    .mockImplementationOnce(() => new Promise<void>((_, reject) => { rejectSecond = reject; }));
  const {callbacks} = setup();
  openParentArea();
  act(() => callbacks.onUpdateReady(update));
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
