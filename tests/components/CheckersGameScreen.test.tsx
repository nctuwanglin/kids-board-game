import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { loadAppData, saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { LESSONS, type CheckersLessonId } from '../../src/features/lessons/catalog';
import { GameScreen } from '../../src/features/play/GameScreen';
import { CHECKERS_COORDS, TOP_CAMP } from '../../src/games/checkers/geometry';
import {
  checkersRules,
  createCheckersState,
  type CheckersState,
} from '../../src/games/checkers/rules';

const appCss = readFileSync('src/app/app.css', 'utf8');
const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes += 1; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function savedGame(
  state: CheckersState,
  mode: 'single' | 'local-two-player',
  lessonId: CheckersLessonId | null = null,
  history: readonly CheckersState[] = [],
) {
  return {
    mode,
    lessonId,
    state: checkersRules.serialize(state),
    history: history.map((historyState) => checkersRules.serialize(historyState)),
  };
}

function unlockCheckersLesson(storage: MemoryStorage, lessonId: CheckersLessonId): void {
  const data = createDefaultAppData();
  const lessonIndex = LESSONS.checkers.findIndex(({ id }) => id === lessonId);
  data.progress.checkers = {
    completedLessons: LESSONS.checkers.slice(0, lessonIndex).map(({ id }) => id),
    hintCount: 0,
  };
  saveAppData(storage, data);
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
  expect(screen.getByRole('button', { name: '選關卡／自由對局' })).toBeVisible();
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
  unlockCheckersLesson(storage, id);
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
  unlockCheckersLesson(storage, 'checkers-full');
  const user = userEvent.setup();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /彩虹池塘/ }));
  await user.click(screen.getByRole('button', { name: '選關卡／自由對局' }));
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
    sessionId: 'checkers-terminal-session',
    difficulty: 'expert',
    hintCount: 3,
  };
  saveAppData(storage, data);
  render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  fireEvent.click(screen.getByLabelText(/4,-4.*紅方彩色玻璃珠/));
  fireEvent.click(screen.getAllByRole('gridcell')[CHECKERS_COORDS.indexOf('4,-5')]);

  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('紅方獲勝');
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  expect(loadAppData(storage).data.gameSummaries[0]).toMatchObject({
    id: 'game-summary:checkers-terminal-session',
    gameId: 'checkers',
    mode: 'local-two-player',
    activity: { type: 'free' },
    result: 'win',
    hints: 3,
    difficulty: 'expert',
  });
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

it('keeps phone portrait playable through a interactive overview and 48px trays', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  const storage = new MemoryStorage();
  const { container } = render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(screen.getByRole('group', { name: '跳棋星形棋盤總覽' })).toBeVisible();
  expect(container.querySelectorAll('.checkers-overview-hole')).toHaveLength(121);
  const pieces = screen.getAllByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ });
  expect(pieces).toHaveLength(10);
  expect(pieces.every((button) => button.classList.contains('compact-checkers-target'))).toBe(true);
  expect(pieces.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);

  const badge = container.querySelector('.checkers-overview-hole .move-badge')!;
  expect(badge.textContent).toBe(pieces[0]?.querySelector('.move-badge')?.textContent);
  fireEvent.click(badge);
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

it('marks and turns the compact overview for only the second local player when enabled', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.settings.rotateTwoPlayerBoard = true;
  saveAppData(storage, data);
  const { container } = render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  fireEvent.click(screen.getAllByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ })[0]);
  fireEvent.click(screen.getAllByRole('button', { name: /移動到第 \d+ 個水波洞/ })[0]);

  expect(container.querySelector('.compact-checkers')).toHaveClass('compact-board-rotated');
  expect(container.querySelector('.compact-checkers')).toHaveAttribute(
    'data-board-orientation',
    'second-player',
  );
  expect(screen.getByRole('group', { name: '跳棋星形棋盤總覽，第二位玩家方向' })).toBeVisible();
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

it('restores and isolates Checkers saves across mode and lesson slots', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const localFreeState = createCheckersState([
    { coord: '0,0', player: 'first' }, { coord: '4,-8', player: 'second' },
  ]);
  const singleFreeState = createCheckersState([
    { coord: '1,0', player: 'first' }, { coord: '4,-8', player: 'second' },
  ]);
  const lessonState = createCheckersState([
    { coord: '0,1', player: 'first' }, { coord: '4,-8', player: 'second' },
  ]);
  data.savedGames['checkers:local-two-player:free'] = savedGame(localFreeState, 'local-two-player');
  data.savedGames['checkers:single:free'] = savedGame(singleFreeState, 'single');
  data.savedGames['checkers:local-two-player:checkers-step'] = savedGame(
    lessonState, 'local-two-player', 'checkers-step',
  );
  saveAppData(storage, data);
  const before = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').savedGames;

  const local = render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  expect(screen.getByLabelText(/0,0.*紅方彩色玻璃珠/)).toBeVisible();
  local.unmount();

  const single = render(
    <GameScreen gameId="checkers" mode="single" npcDifficulty="practice" storage={storage} />,
  );
  expect(screen.getByLabelText(/1,0.*紅方彩色玻璃珠/)).toBeVisible();
  single.unmount();

  render(
    <GameScreen
      gameId="checkers"
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="checkers-step"
      storage={storage}
    />,
  );
  fireEvent.click(screen.getByLabelText(/0,1.*紅方彩色玻璃珠/));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);

  const after = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').savedGames;
  expect(after['checkers:local-two-player:free']).toEqual(before['checkers:local-two-player:free']);
  expect(after['checkers:single:free']).toEqual(before['checkers:single:free']);
  expect(after['checkers:local-two-player:checkers-step'].state)
    .not.toEqual(before['checkers:local-two-player:checkers-step'].state);
});

it('locks every Checkers input while the NPC owns the turn', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['checkers:single:free'] = savedGame(
    createCheckersState(undefined, 'second'), 'single',
  );
  saveAppData(storage, data);
  render(<GameScreen gameId="checkers" mode="single" npcDifficulty="practice" storage={storage} />);

  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.getByRole('button', { name: '小兔子提示' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '悔棋' })).toBeDisabled();
  await act(async () => vi.advanceTimersByTime(250));

  expect(screen.getByText('紅方輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('undoes the child and NPC plies back to the previous red turn', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const initial = checkersRules.initialState();
  render(<GameScreen gameId="checkers" mode="single" npcDifficulty="practice" storage={storage} />);

  fireEvent.click(screen.getAllByLabelText(/紅方彩色玻璃珠/)[0]);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('紅方輪到你')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(checkersRules.deserialize(saved.savedGames['checkers:single:free'].state)).toEqual(initial);
});

it('blocks local Checkers moves during the handoff window', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  fireEvent.click(screen.getAllByLabelText(/紅方彩色玻璃珠/)[0]);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  const writesDuringHandoff = storage.writes;
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  expect(storage.writes).toBe(writesDuringHandoff);

  await act(async () => vi.advanceTimersByTime(2_000));
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('uses blue marble coaching copy when blue selects and deselects locally', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['checkers:local-two-player:free'] = savedGame(
    createCheckersState(undefined, 'second'), 'local-two-player',
  );
  saveAppData(storage, data);
  render(
    <GameScreen gameId="checkers" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  const blue = screen.getAllByLabelText(/藍方彩色玻璃珠/)[0];

  fireEvent.click(blue);
  expect(screen.getByText('藍方玻璃珠可以走到亮起來的水波洞。')).toBeVisible();
  fireEvent.click(blue);
  expect(screen.getByText('先選一顆藍色玻璃珠，再跳進亮亮的水波洞。')).toBeVisible();
  expect(screen.queryByText(/先選一顆紅色玻璃珠/)).not.toBeInTheDocument();
});
