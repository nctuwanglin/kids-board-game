import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { LESSONS, type CheckersLessonId } from '../../src/features/lessons/catalog';
import { GameScreen } from '../../src/features/play/GameScreen';
import { CHECKERS_COORDS, TOP_CAMP } from '../../src/games/checkers/geometry';
import { checkersRules, createCheckersState } from '../../src/games/checkers/rules';

const appCss = readFileSync('src/app/app.css', 'utf8');
const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes += 1; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

const CHECKERS_ACTIVITY_CASES: readonly {
  id: CheckersLessonId;
  title: string;
  cueLabel: string;
}[] = [
  { id: 'checkers-pieces', title: '彩色玻璃珠認識站', cueLabel: '紅藍玻璃珠圖' },
  { id: 'checkers-step', title: '相鄰水波小教室', cueLabel: '相鄰水波圖' },
  { id: 'checkers-mini', title: '六珠連跳池塘', cueLabel: '連跳水波圖' },
  { id: 'checkers-full', title: '121 洞完整對局', cueLabel: '完整星形棋盤圖' },
];

it('opens 彩虹池塘 modes and four catalog-driven pictorial stages', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /彩虹池塘/ }));
  expect(screen.getByRole('button', { name: '單人對森林夥伴' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  for (const activity of CHECKERS_ACTIVITY_CASES) {
    expect(screen.getByRole('button', { name: new RegExp(activity.title) })).toBeVisible();
    expect(screen.getByRole('img', { name: activity.cueLabel })).toBeVisible();
  }
});

it.each(CHECKERS_ACTIVITY_CASES)('routes $id through direct local play and an isolated save', async ({ id, title }) => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /彩虹池塘/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));

  const lesson = LESSONS.checkers.find((candidate) => candidate.id === id)!;
  expect(screen.getByText(`任務：${lesson.goal}`)).toBeVisible();
  expect(screen.getAllByRole('gridcell')).toHaveLength(121);
  fireEvent.click(screen.getAllByLabelText(/紅方彩色玻璃珠/)[0]);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);

  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames[`checkers:local-two-player:${id}`]).toBeDefined();
});

it('routes a full Chinese checkers lesson through single-player mode and returns an NPC move', async () => {
  const storage = new MemoryStorage();
  const user = userEvent.setup();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /彩虹池塘/ }));
  await user.click(screen.getByRole('button', { name: '單人對森林夥伴' }));
  await user.click(screen.getByRole('button', { name: /一起練習/ }));
  await user.click(screen.getByRole('button', { name: /121 洞完整對局/ }));
  expect(screen.getByRole('grid', { name: '跳棋星形棋盤' })).toBeVisible();

  vi.useFakeTimers();
  fireEvent.click(screen.getAllByLabelText(/紅方彩色玻璃珠/)[0]);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  await act(async () => vi.advanceTimersByTime(250));

  expect(screen.getByText('紅方輪到你')).toBeVisible();
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  const restored = checkersRules.deserialize(saved.savedGames['checkers:single:checkers-full'].state);
  expect(restored.turn).toBe('first');
});

it('renders named red and blue glass-marble pictograms on all 121 direct holes', () => {
  const { container } = render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  expect(screen.getAllByRole('gridcell')).toHaveLength(121);
  expect(screen.getAllByLabelText(/紅方彩色玻璃珠/)).toHaveLength(10);
  expect(screen.getAllByLabelText(/藍方彩色玻璃珠/)).toHaveLength(10);
  expect(container.querySelectorAll('.checkers-marble')).toHaveLength(20);
  expect(container.textContent).toContain('🔴');
  expect(container.textContent).toContain('🔵');
});

it('ends direct play only after the tenth red marble reaches the blue target camp', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['checkers:local-two-player:free'] = {
    mode: 'local-two-player', lessonId: null,
    state: checkersRules.serialize(createCheckersState([
      ...TOP_CAMP.slice(0, 9).map((coord) => ({ coord, player: 'first' as const })),
      { coord: '4,-4', player: 'first' },
    ])),
    history: [],
  };
  saveAppData(storage, data);
  render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  fireEvent.click(screen.getByLabelText(/4,-4.*紅方彩色玻璃珠/));
  fireEvent.click(screen.getAllByRole('gridcell')[CHECKERS_COORDS.indexOf('4,-5')]);

  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('紅方獲勝');
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
});

it('exposes 48px direct star holes without overlapping grid targets at 624px and above', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 624 });
  render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  const board = screen.getByRole('grid', { name: '跳棋星形棋盤' });

  expect(board).toHaveClass('checkers-board', 'board-target-48');
  expect(board).toHaveAttribute('data-target-cell-size', '48px');
  expect(board).toHaveAttribute('data-board-columns', '13');
  expect(board).toHaveAttribute('data-board-rows', '17');
  expect(appCss).toContain('--checkers-playable-min: 624px');
  expect(appCss).toMatch(/\.checkers-board[\s\S]*?--checkers-hole-size: 48px/);
  expect(appCss).toMatch(/\.checkers-board[\s\S]*?grid-template-columns: repeat\(26, 24px\)/);
  expect(appCss).toMatch(/\.checkers-board \.board-cell[\s\S]*?width: var\(--checkers-hole-size\)/);
});

it('keeps phone portrait playable through a non-interactive overview and 48px trays', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  const storage = new MemoryStorage();
  const { container } = render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: '跳棋星形棋盤總覽' })).toBeVisible();
  expect(container.querySelectorAll('.checkers-overview-hole')).toHaveLength(121);
  const pieces = screen.getAllByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ });
  expect(pieces).toHaveLength(10);
  expect(pieces.every((button) => button.classList.contains('compact-checkers-target'))).toBe(true);
  expect(pieces.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);

  fireEvent.click(pieces[0]);
  expect(container.querySelectorAll('.checkers-overview-hole.is-selected')).toHaveLength(1);
  expect(screen.getByRole('button', { name: '換一顆玻璃珠' })).toBeVisible();
  const destinations = screen.getAllByRole('button', { name: /移動到第 \d+ 個水波洞/ });
  expect(destinations.length).toBeGreaterThan(0);
  expect(destinations.every((button) => button.classList.contains('compact-checkers-target'))).toBe(true);
  expect(destinations.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);
  expect(container.querySelectorAll('.checkers-overview-hole.is-legal').length).toBe(destinations.length);

  fireEvent.click(destinations[0]);
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames['checkers:local-two-player:free']).toBeDefined();
  expect(checkersRules.deserialize(saved.savedGames['checkers:local-two-player:free'].state).turn)
    .toBe('second');
});

it('uses the same compact tray for a lesson with fewer pieces and supports changing selection', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  render(
    <GameScreen
      gameId="checkers"
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="checkers-step"
      storage={new MemoryStorage()}
    />,
  );

  const pieces = screen.getAllByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ });
  expect(pieces).toHaveLength(1);
  fireEvent.click(pieces[0]);
  expect(screen.getAllByRole('button', { name: /移動到第 \d+ 個水波洞/ })).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: '換一顆玻璃珠' }));
  expect(screen.getAllByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ })).toHaveLength(1);
});
