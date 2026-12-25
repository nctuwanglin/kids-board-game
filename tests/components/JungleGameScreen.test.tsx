import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { GameScreen } from '../../src/features/play/GameScreen';
import { createJungleState, jungleRules } from '../../src/games/jungle/rules';
import { LESSONS, type JungleLessonId } from '../../src/features/lessons/catalog';

const appCss = readFileSync('src/app/app.css', 'utf8');
const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes += 1; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function unlockJungleLesson(storage: MemoryStorage, lessonId: JungleLessonId): void {
  const data = createDefaultAppData();
  const lessonIndex = LESSONS.jungle.findIndex(({ id }) => id === lessonId);
  data.progress.jungle = {
    completedLessons: LESSONS.jungle.slice(0, lessonIndex).map(({ id }) => id),
    hintCount: 0,
  };
  saveAppData(storage, data);
}

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

const JUNGLE_ACTIVITY_CASES: readonly {
  id: JungleLessonId;
  title: string;
  cueLabel: string;
}[] = [
  { id: 'jungle-pieces', title: '八獸認識站', cueLabel: '八獸階級圖' },
  { id: 'jungle-terrain', title: '地形與跳河小教室', cueLabel: '河流陷阱獸穴圖' },
  { id: 'jungle-mini', title: '四獸迷你對局', cueLabel: '四獸圖' },
  { id: 'jungle-full', title: '7×9 完整對局', cueLabel: '完整獸陣圖' },
];

it('shows four visually distinct Jungle stages from catalog metadata', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  for (const activity of JUNGLE_ACTIVITY_CASES) {
    expect(screen.getByRole('button', { name: new RegExp(activity.title) })).toBeVisible();
    expect(screen.getByRole('img', { name: activity.cueLabel })).toBeVisible();
  }
  expect(new Set(JUNGLE_ACTIVITY_CASES.map(({ cueLabel }) => (
    screen.getByRole('img', { name: cueLabel }).textContent
  ))).size).toBe(4);
});

it.each(JUNGLE_ACTIVITY_CASES)('routes $id with its goal and isolated save key', async ({ id, title }) => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  unlockJungleLesson(storage, id);
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));

  const lesson = LESSONS.jungle.find((candidate) => candidate.id === id)!;
  expect(screen.getByText(`任務：${lesson.goal}`)).toBeVisible();
  expect(screen.getAllByRole('gridcell')).toHaveLength(63);
  fireEvent.click(screen.getAllByLabelText(/綠方/)[0]);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames[`jungle:local-two-player:${id}`]).toBeDefined();
});

it('routes full Jungle play through single-player mode', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  unlockJungleLesson(storage, 'jungle-full');
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: '選關卡／自由對局' }));
  await user.click(screen.getByRole('button', { name: /7×9 完整對局/ }));
  expect(screen.getByRole('grid', { name: '鬥獸棋棋盤' })).toBeVisible();
});

it('renders non-color terrain cues and distinct named animal pictograms', () => {
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);

  expect(screen.getAllByText('≋').length).toBeGreaterThan(0);
  for (const icon of Array.from("🐘🦁🐯🐆🐺🐶🐱🐭")) expect(screen.getAllByText(icon)).toHaveLength(2);
  expect(screen.getByLabelText(/第 7 列第 7 格，綠方老鼠/)).toBeVisible();
  expect(screen.getByLabelText(/第 7 列第 1 格，綠方大象/)).toBeVisible();
  expect(screen.getByLabelText(/第 9 列第 1 格，綠方老虎/)).toBeVisible();
  expect(screen.getByLabelText(/第 9 列第 7 格，綠方獅子/)).toBeVisible();
});

it('shows stable non-color owner cues and labels for both traps and dens', () => {
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);

  expect(screen.getAllByText('△')).toHaveLength(3);
  expect(screen.getAllByText('▽')).toHaveLength(3);
  expect(screen.getByText('⌂▲')).toBeVisible();
  expect(screen.getByText('⌂▼')).toBeVisible();
  expect(screen.getAllByLabelText(/綠方陷阱/)).toHaveLength(3);
  expect(screen.getAllByLabelText(/金方陷阱/)).toHaveLength(3);
  expect(screen.getByLabelText(/綠方獸穴/)).toBeVisible();
  expect(screen.getByLabelText(/金方獸穴/)).toBeVisible();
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

it('ends on an opponent-den win and prevents every later move or save', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['jungle:local-two-player:free'] = {
    mode: 'local-two-player', lessonId: null,
    state: jungleRules.serialize(createJungleState([
      { animal: 'cat', player: 'first', row: 1, col: 3 },
      { animal: 'rat', player: 'second', row: 8, col: 6 },
    ])),
    history: [],
  };
  saveAppData(storage, data);
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  const board = screen.getByRole('grid', { name: '鬥獸棋棋盤' });
  fireEvent.click(within(board).getAllByRole('gridcell')[10]);
  fireEvent.click(within(board).getAllByRole('gridcell')[3]);

  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('綠方獲勝');
  expect(screen.queryByText('換你囉')).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: '勝利獎盃' })).toBeVisible();
  expect(screen.getByRole('button', { name: '再玩一次' })).toBeVisible();
  expect(screen.getByRole('button', { name: '回森林地圖' })).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.getByRole('button', { name: '小兔子提示' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '悔棋' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '暫停' })).toBeDisabled();

  const writesAfterWin = storage.writes;
  const savedAfterWin = storage.getItem(STORAGE_KEY);
  fireEvent.click(within(board).getAllByRole('gridcell')[4]);
  expect(storage.writes).toBe(writesAfterWin);
  expect(storage.getItem(STORAGE_KEY)).toBe(savedAfterWin);
});

it('shows a terminal winner instead of scheduling play when the side to move has no move', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['jungle:single:free'] = {
    mode: 'single', lessonId: null,
    state: jungleRules.serialize(createJungleState([
      { animal: 'cat', player: 'second', row: 8, col: 6 },
      { animal: 'elephant', player: 'first', row: 8, col: 5 },
      { animal: 'elephant', player: 'first', row: 7, col: 6 },
    ], 'second')),
    history: [],
  };
  saveAppData(storage, data);
  render(<GameScreen gameId="jungle" mode="single" npcDifficulty="expert" storage={storage} />);

  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('綠方獲勝');
  expect(screen.queryByText('森林夥伴正在想')).not.toBeInTheDocument();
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

it('does not complete terrain progress after an accepted ordinary move', () => {
  const storage = new MemoryStorage();
  unlockJungleLesson(storage, 'jungle-terrain');
  render(
    <GameScreen
      gameId="jungle"
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="jungle-terrain"
      storage={storage}
    />,
  );
  const cells = screen.getAllByRole('gridcell');
  fireEvent.click(cells[17]);
  fireEvent.click(cells[16]);

  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.progress.jungle?.completedLessons ?? []).not.toContain('jungle-terrain');
});

it.each([
  { label: 'rat water entry', from: 21, to: 22 },
  { label: 'lion river jump', from: 15, to: 43 },
  { label: 'tiger river jump', from: 47, to: 19 },
])('completes terrain progress through accepted $label flow', ({ from, to }) => {
  const storage = new MemoryStorage();
  unlockJungleLesson(storage, 'jungle-terrain');
  render(
    <GameScreen
      gameId="jungle"
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="jungle-terrain"
      storage={storage}
    />,
  );
  const cells = screen.getAllByRole('gridcell');
  fireEvent.click(cells[from]);
  fireEvent.click(cells[to]);

  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.progress.jungle.completedLessons).toContain('jungle-terrain');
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
  expect(appCss).toContain('--jungle-playable-min: 336px');
  expect(appCss).not.toContain('min-width: 320px');
});

it('shows a non-interactive rabbit width notice below 336px with no gameplay cells', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 335 });
  render(<GameScreen gameId="jungle" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);

  expect(screen.getByRole('status', { name: '需要較寬的畫面' })).toBeVisible();
  expect(screen.getByRole('img', { name: '轉動畫面的小兔子' })).toBeVisible();
  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(screen.queryAllByRole('gridcell')).toHaveLength(0);
});
