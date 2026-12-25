import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { LESSONS, type XiangqiLessonId } from '../../src/features/lessons/catalog';
import { GameScreen } from '../../src/features/play/GameScreen';
import {
  createXiangqiState,
  xiangqiRules,
  type XiangqiState,
} from '../../src/games/xiangqi/rules';

const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes += 1; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function savedGame(
  state: XiangqiState,
  mode: 'single' | 'local-two-player',
  lessonId: XiangqiLessonId | null = null,
  history: readonly XiangqiState[] = [],
) {
  return {
    mode,
    lessonId,
    state: xiangqiRules.serialize(state),
    history: history.map((item) => xiangqiRules.serialize(item)),
  };
}

function unlockXiangqiLesson(storage: MemoryStorage, lessonId: XiangqiLessonId): void {
  const data = createDefaultAppData();
  const lessonIndex = LESSONS.xiangqi.findIndex(({ id }) => id === lessonId);
  data.progress.xiangqi = {
    completedLessons: LESSONS.xiangqi.slice(0, lessonIndex).map(({ id }) => id),
    hintCount: 0,
  };
  saveAppData(storage, data);
}

function loadSaved(storage: MemoryStorage, key: string): XiangqiState {
  const data = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  return xiangqiRules.deserialize(data.savedGames[key].state);
}

function moveRedSoldier(): void {
  fireEvent.click(screen.getByLabelText(/第 7 列第 1 路，紅方兵棋/));
  fireEvent.click(screen.getByLabelText(/可以走到這裡，第 6 列第 1 路/));
}

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

const XIANGQI_ACTIVITIES: readonly {
  id: XiangqiLessonId;
  title: string;
  cueLabel: string;
}[] = [
  { id: 'xiangqi-pieces', title: '七子竹林認識站', cueLabel: '七種象棋棋子圖' },
  { id: 'xiangqi-moves', title: '車馬炮走法小教室', cueLabel: '車馬炮走法圖' },
  { id: 'xiangqi-mini', title: '護帥迷你棋局', cueLabel: '象棋護帥圖' },
  { id: 'xiangqi-full', title: '9×10 完整對局', cueLabel: '完整象棋盤圖' },
];

it('opens 將軍竹林 modes and all four catalog-driven pictorial stages', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /將軍竹林/ }));
  expect(screen.getByRole('button', { name: '選關卡／自由對局' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  for (const activity of XIANGQI_ACTIVITIES) {
    expect(screen.getByRole('button', { name: new RegExp(activity.title) })).toBeVisible();
    expect(screen.getByRole('img', { name: activity.cueLabel })).toBeVisible();
  }
});

it.each(XIANGQI_ACTIVITIES)('routes $id into a 90-point lesson and isolated save slot', async ({ id, title }) => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  unlockXiangqiLesson(storage, id);
  render(<App storage={storage} />);
  await user.click(screen.getByRole('button', { name: /將軍竹林/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));

  expect(screen.getByText(`任務：${LESSONS.xiangqi.find((lesson) => lesson.id === id)!.goal}`)).toBeVisible();
  expect(screen.getByRole('grid', { name: '象棋楚河漢界棋盤' })).toBeVisible();
  expect(screen.getAllByRole('gridcell')).toHaveLength(90);
  const redPiece = screen.getAllByLabelText(/紅方.*棋/)[0];
  fireEvent.click(redPiece);
  const target = screen.queryAllByLabelText(/可以走到這裡/)[0];
  if (target) fireEvent.click(target);

  const data = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  if (target) expect(data.savedGames[`xiangqi:local-two-player:${id}`]).toBeDefined();
});

it('renders 32 large named pieces with side shapes, river, palaces, captures, and check cues', () => {
  const { container } = render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  expect(screen.getAllByRole('gridcell')).toHaveLength(90);
  expect(screen.getAllByLabelText(/紅方.*棋/)).toHaveLength(16);
  expect(screen.getAllByLabelText(/黑方.*棋/)).toHaveLength(16);
  expect(container.querySelectorAll('.xiangqi-piece')).toHaveLength(32);
  expect(container.querySelectorAll('.xiangqi-piece-first .side-cue')).toHaveLength(16);
  expect(container.querySelectorAll('.xiangqi-piece-second .side-cue')).toHaveLength(16);
  expect(container.querySelector('.xiangqi-river-label')).toHaveTextContent('楚河漢界');
  expect(container.querySelectorAll('.xiangqi-river-boundary')).toHaveLength(9);
  expect(container.querySelectorAll('.xiangqi-river-bank')).toHaveLength(0);
  expect(container.querySelectorAll('.xiangqi-palace-line').length).toBeGreaterThan(0);

  fireEvent.click(screen.getByLabelText(/第 7 列第 1 路，紅方兵棋/));
  expect(screen.getByLabelText(/可以走到這裡，第 6 列第 1 路/)).toBeVisible();
});

it('uses a 48px direct board at the 438px boundary and compact 48px controls below it', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 438 });
  const direct = render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  const board = screen.getByRole('grid', { name: '象棋楚河漢界棋盤' });
  expect(board).toHaveClass('xiangqi-board', 'board-target-48');
  expect(board).toHaveAttribute('data-target-cell-size', '48px');
  expect(board).toHaveAttribute('data-board-columns', '9');
  expect(board).toHaveAttribute('data-board-rows', '10');
  direct.unmount();

  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 437 });
  const compact = render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(screen.getByRole('group', { name: '象棋棋盤總覽' })).toBeVisible();
  const pieces = screen.getAllByRole('button', { name: /選擇紅方.*棋/ });
  expect(pieces).toHaveLength(16);
  expect(pieces.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);
  fireEvent.click(pieces.find((button) => button.getAttribute('aria-label')?.includes('第 7 列第 1 路'))!);
  const targets = screen.getAllByRole('button', { name: /移動到第 .*列第 .*路/ });
  expect(targets.length).toBeGreaterThan(0);
  expect(targets.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);
  expect(compact.container.querySelectorAll('.compact-xiangqi-overview-cell')).toHaveLength(90);
});

it('returns a black NPC reply and undoes both plies to the previous red turn', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const initial = xiangqiRules.initialState();
  render(<GameScreen gameId="xiangqi" mode="single" npcDifficulty="practice" storage={storage} />);

  moveRedSoldier();
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('紅方輪到你')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
  expect(loadSaved(storage, 'xiangqi:single:free')).toEqual(initial);
});

it('isolates mode saves and locks local input during the black handoff', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const single = moveRedOnly(xiangqiRules.initialState());
  data.savedGames['xiangqi:single:free'] = savedGame(single, 'single');
  saveAppData(storage, data);
  render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  moveRedSoldier();
  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  expect(loadSaved(storage, 'xiangqi:single:free')).toEqual(single);
  await act(async () => vi.advanceTimersByTime(2_000));
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('supports hint, pause, check-only evasion, terminal winner, and replay', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const checked = createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 3 },
    { type: 'rook', player: 'second', row: 5, col: 4 },
    { type: 'rook', player: 'first', row: 8, col: 0 },
    { type: 'general', player: 'first', row: 9, col: 4 },
  ], 'first');
  data.savedGames['xiangqi:local-two-player:free'] = savedGame(checked, 'local-two-player');
  saveAppData(storage, data);
  const checkedView = render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  expect(screen.getByText(/帥被將軍了/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '小兔子提示' }));
  expect((await screen.findAllByLabelText(/可以走到這裡/)).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  expect(screen.getByRole('dialog', { name: '棋局暫停' })).toBeVisible();
  checkedView.unmount();

  const terminalStorage = new MemoryStorage();
  const terminalData = createDefaultAppData();
  const mate = createXiangqiState([
    { type: 'general', player: 'second', row: 0, col: 4 },
    { type: 'rook', player: 'first', row: 1, col: 4 },
    { type: 'soldier', player: 'first', row: 1, col: 3 },
    { type: 'soldier', player: 'first', row: 1, col: 5 },
    { type: 'general', player: 'first', row: 9, col: 4 },
  ], 'second');
  terminalData.savedGames['xiangqi:local-two-player:free'] = savedGame(mate, 'local-two-player');
  saveAppData(terminalStorage, terminalData);
  render(
    <GameScreen gameId="xiangqi" mode="local-two-player" npcDifficulty="practice" storage={terminalStorage} />,
  );
  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('紅方獲勝');
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '再玩一次' }));
  expect(loadSaved(terminalStorage, 'xiangqi:local-two-player:free')).toEqual(xiangqiRules.initialState());
});

function moveRedOnly(initial: XiangqiState): XiangqiState {
  const candidate = xiangqiRules.legalMoves(initial).find(({ from, to }) => (
    from.row === 6 && from.col === 0 && to.row === 5 && to.col === 0
  ));
  if (!candidate) throw new Error('Missing red soldier fixture move');
  return xiangqiRules.applyMove(initial, candidate);
}
