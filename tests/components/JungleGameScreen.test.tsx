import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { GameScreen } from '../../src/features/play/GameScreen';
import { createJungleState, jungleRules } from '../../src/games/jungle/rules';

const appCss = readFileSync('src/app/app.css', 'utf8');
const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

afterEach(() => vi.useRealTimers());

it('routes the Jungle kingdom into lesson and full 7×9 play for both mode choices', async () => {
  const user = userEvent.setup();
  const app = render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  expect(screen.getByRole('button', { name: /地形與跳河小教室/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /7×9 完整對局/ })).toBeVisible();
  await user.click(screen.getByRole('button', { name: /地形與跳河小教室/ }));
  expect(screen.getByRole('heading', { name: '勇者草原棋局' })).toBeVisible();
  expect(within(screen.getByRole('grid', { name: '鬥獸棋棋盤' })).getAllByRole('gridcell')).toHaveLength(63);

  app.unmount();
  render(<App storage={new MemoryStorage()} />);
  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: '單人對森林夥伴' }));
  await user.click(screen.getByRole('button', { name: /一起練習/ }));
  await user.click(screen.getByRole('button', { name: /7×9 完整對局/ }));
  expect(screen.getByRole('grid', { name: '鬥獸棋棋盤' })).toBeVisible();
});

it('renders non-color terrain cues and distinct named animal pictograms', () => {
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);

  expect(screen.getAllByText('≋').length).toBeGreaterThan(0);
  expect(screen.getAllByText('×').length).toBeGreaterThan(0);
  expect(screen.getAllByText('⌂').length).toBeGreaterThan(0);
  expect(screen.getByLabelText(/第 7 列第 7 格，綠方老鼠/)).toBeVisible();
  expect(screen.getByLabelText(/第 7 列第 1 格，綠方大象/)).toBeVisible();
  expect(screen.getByLabelText(/第 9 列第 1 格，綠方老虎/)).toBeVisible();
  expect(screen.getByLabelText(/第 9 列第 7 格，綠方獅子/)).toBeVisible();
});

it('selects a Jungle animal, highlights only its legal destinations, saves, and hands off locally', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  const board = screen.getByRole('grid', { name: '鬥獸棋棋盤' });

  fireEvent.click(screen.getByLabelText(/第 7 列第 1 格，綠方大象/));
  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(screen.getByText('換你囉')).toBeVisible();
  expect(within(board).getAllByRole('gridcell')[0]).toBeDisabled();
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames['jungle:local-two-player:free']).toBeDefined();
  expect(saved.savedGames['reversi:local-two-player:free']).toBeUndefined();

  await act(async () => vi.advanceTimersByTime(2_000));
  expect(within(board).getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('keeps Jungle input locked through NPC ownership and returns a legal move', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const npcState = createJungleState(undefined, 'second');
  data.savedGames['jungle:single:free'] = {
    mode: 'single', lessonId: null,
    state: jungleRules.serialize(npcState), history: [],
  };
  saveAppData(storage, data);
  render(<GameScreen gameId="jungle" mode="single" npcDifficulty="practice" storage={storage} />);

  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();
  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('綠方輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  const restored = jungleRules.deserialize(saved.savedGames['jungle:single:free'].state);
  expect(restored.turn).toBe('first');
});

it('isolates Jungle free, lesson, and Reversi save contexts', () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['reversi:local-two-player:free'] = { untouched: true };
  saveAppData(storage, data);

  const free = render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  fireEvent.click(screen.getByLabelText(/第 7 列第 1 格，綠方大象/));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  free.unmount();

  render(<GameScreen gameId="jungle" mode="single" npcDifficulty="practice" initialLesson="jungle-terrain" storage={storage} />);
  fireEvent.click(screen.getByLabelText(/第 4 列第 1 格，綠方老鼠/));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames['reversi:local-two-player:free']).toEqual({ untouched: true });
  expect(saved.savedGames['jungle:local-two-player:free']).toBeDefined();
  expect(saved.savedGames['jungle:single:jungle-terrain']).toBeDefined();
});

it('exposes the phone 48px-target contract for all 63 cells on the 336px-wide Jungle board', () => {
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);
  const board = screen.getByRole('grid', { name: '鬥獸棋棋盤' });
  expect(board).toHaveClass('jungle-board', 'board-target-48');
  expect(board).toHaveAttribute('data-target-cell-size', '48px');
  expect(board).toHaveAttribute('data-board-columns', '7');
  expect(board).toHaveAttribute('data-board-rows', '9');
  expect(appCss).toMatch(/\.jungle-board[\s\S]*?grid-template-columns: repeat\(7,/);
  expect(appCss).toMatch(/\.jungle-board\.board-target-48[\s\S]*?--target-board-width: calc\(48px \* 7\)/);
  expect(appCss).toMatch(/\.jungle-board\.board-target-48[\s\S]*?width: min\(100%, var\(--target-board-width\)\)/);
});
