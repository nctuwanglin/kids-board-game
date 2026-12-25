import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/app/App';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { LESSONS, type ChessLessonId } from '../../src/features/lessons/catalog';
import { GameScreen } from '../../src/features/play/GameScreen';
import {
  chessPieceAt,
  chessRules,
  chessState,
  squareToPosition,
  type ChessState,
} from '../../src/games/chess/rules';

const STORAGE_KEY = 'qiqi-forest:v1';

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  writes = 0;
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes += 1; this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

function savedGame(
  state: ChessState,
  mode: 'single' | 'local-two-player',
  lessonId: ChessLessonId | null = null,
  history: readonly ChessState[] = [],
  pendingPromotion?: { from: string; to: string },
) {
  return {
    mode,
    lessonId,
    state: chessRules.serialize(state),
    history: history.map((item) => chessRules.serialize(item)),
    ...(pendingPromotion ? { pendingPromotion } : {}),
  };
}

function unlockChessLesson(storage: MemoryStorage, lessonId: ChessLessonId): void {
  const data = createDefaultAppData();
  const lessonIndex = LESSONS.chess.findIndex(({ id }) => id === lessonId);
  data.progress.chess = {
    completedLessons: LESSONS.chess.slice(0, lessonIndex).map(({ id }) => id),
    hintCount: 0,
  };
  saveAppData(storage, data);
}

function loadSaved(storage: MemoryStorage, key: string): ChessState {
  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  return chessRules.deserialize(saved.savedGames[key].state);
}

function moveBySquares(from: string, to: string): void {
  const source = screen.getByLabelText(new RegExp(`${from}.*棋`));
  if (source.getAttribute('aria-pressed') !== 'true') fireEvent.click(source);
  fireEvent.click(screen.getByLabelText(new RegExp(`可以走到這裡.*${to}`)));
}

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
});

const CHESS_ACTIVITIES: readonly { id: ChessLessonId; title: string; cueLabel: string }[] = [
  { id: 'chess-pieces', title: '城堡棋子認識站', cueLabel: '六種西洋棋子圖' },
  { id: 'chess-moves', title: '三種走法小教室', cueLabel: '西洋棋走法圖' },
  { id: 'chess-mini', title: '守護國王迷你局', cueLabel: '守護國王圖' },
  { id: 'chess-full', title: '8×8 完整對局', cueLabel: '完整西洋棋盤圖' },
];

it('opens 城堡山谷 modes and all four catalog-driven pictorial stages', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /城堡山谷/ }));
  expect(screen.getByRole('button', { name: '選關卡／自由對局' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  for (const activity of CHESS_ACTIVITIES) {
    expect(screen.getByRole('button', { name: new RegExp(activity.title) })).toBeVisible();
    expect(screen.getByRole('img', { name: activity.cueLabel })).toBeVisible();
  }
});

it.each(CHESS_ACTIVITIES)('routes $id into its lesson and isolated save slot', async ({ id, title }) => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  unlockChessLesson(storage, id);
  render(<App storage={storage} />);
  await user.click(screen.getByRole('button', { name: /城堡山谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: new RegExp(title) }));

  expect(screen.getByText(`任務：${LESSONS.chess.find((lesson) => lesson.id === id)!.goal}`)).toBeVisible();
  expect(screen.getByRole('grid', { name: '西洋棋城堡棋盤' })).toBeVisible();
  expect(screen.getAllByRole('gridcell')).toHaveLength(64);
  const firstPiece = screen.getAllByLabelText(/白方.*棋/)[0];
  fireEvent.click(firstPiece);
  const target = screen.queryAllByLabelText(/可以走到這裡/)[0];
  if (target) fireEvent.click(target);

  const data = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  if (target) expect(data.savedGames[`chess:local-two-player:${id}`]).toBeDefined();
});

it('routes an independent free game through the App and saves it outside lesson slots', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  render(<App storage={storage} />);
  await user.click(screen.getByRole('button', { name: /城堡山谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: /8×8 自由對局/ }));

  expect(screen.queryByText(/^任務：/)).not.toBeInTheDocument();
  moveBySquares('e2', 'e4');
  const data = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(data.savedGames['chess:local-two-player:free']).toBeDefined();
  expect(data.savedGames['chess:local-two-player:chess-full']).toBeUndefined();
});

it('renders 32 named chess pictograms with shape and side cues', () => {
  const { container } = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  expect(screen.getAllByRole('gridcell')).toHaveLength(64);
  expect(screen.getAllByLabelText(/白方.*棋/)).toHaveLength(16);
  expect(screen.getAllByLabelText(/黑方.*棋/)).toHaveLength(16);
  expect(container.querySelectorAll('.chess-piece')).toHaveLength(32);
  expect(container.querySelectorAll('.chess-piece-first .side-cue')).toHaveLength(16);
  expect(container.querySelectorAll('.chess-piece-second .side-cue')).toHaveLength(16);
});

it('waits for a keyboard-only promotion choice and persists pending coordinates first', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('8/P7/8/8/8/8/8/k6K w - - 0 1');
  data.savedGames['chess:local-two-player:free'] = savedGame(before, 'local-two-player');
  saveAppData(storage, data);
  render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  moveBySquares('a7', 'a8');
  const dialog = screen.getByRole('dialog', { name: '選擇升變棋子' });
  const choices = ['升變成皇后', '升變成城堡', '升變成主教', '升變成騎士'];
  for (const name of choices) {
    const button = screen.getByRole('button', { name });
    expect(dialog).toContainElement(button);
    expect(button).toHaveAttribute('data-target-size', '48px');
  }
  expect(loadSaved(storage, 'chess:local-two-player:free')).toEqual(before);
  const pending = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    .savedGames['chess:local-two-player:free'].pendingPromotion;
  expect(pending).toEqual({ from: 'a7', to: 'a8' });

  screen.getByRole('button', { name: '升變成城堡' }).focus();
  await user.keyboard('{Enter}');
  const saved = loadSaved(storage, 'chess:local-two-player:free');
  expect(chessPieceAt(saved, squareToPosition('a8'))?.type).toBe('r');
  expect(saved.moves).toHaveLength(1);
  expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    .savedGames['chess:local-two-player:free'].pendingPromotion).toBeUndefined();
});

it('restores a valid pending promotion by re-deriving all four current legal moves', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('8/P7/8/8/8/8/8/k6K w - - 0 1');
  data.savedGames['chess:local-two-player:free'] = savedGame(
    before, 'local-two-player', null, [], { from: 'a7', to: 'a8' },
  );
  saveAppData(storage, data);
  const first = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  expect(screen.getByRole('dialog', { name: '選擇升變棋子' })).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  screen.getByRole('button', { name: '升變成皇后' }).focus();
  await user.keyboard(' ');
  expect(loadSaved(storage, 'chess:local-two-player:free').moves).toHaveLength(1);
  first.unmount();

  render(<GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  expect(screen.queryByRole('dialog', { name: '選擇升變棋子' })).not.toBeInTheDocument();
  expect(chessPieceAt(
    loadSaved(storage, 'chess:local-two-player:free'), squareToPosition('a8'),
  )?.type).toBe('q');
});

it('discards a single-player NPC promotion payload and lets the NPC move without stale pending', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('7k/8/8/8/8/8/p7/7K b - - 0 1');
  data.savedGames['chess:single:free'] = savedGame(
    before, 'single', null, [], { from: 'a2', to: 'a1' },
  );
  saveAppData(storage, data);
  render(<GameScreen gameId="chess" mode="single" npcDifficulty="practice" storage={storage} />);

  expect(screen.queryByRole('dialog', { name: '選擇升變棋子' })).not.toBeInTheDocument();
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  await act(async () => vi.advanceTimersByTime(250));

  const saved = loadSaved(storage, 'chess:single:free');
  expect(saved.moves).toHaveLength(1);
  expect(chessRules.currentPlayer(saved)).toBe('first');
  expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    .savedGames['chess:single:free'].pendingPromotion).toBeUndefined();
  expect(screen.queryByRole('dialog', { name: '選擇升變棋子' })).not.toBeInTheDocument();
});

it('restores a single-player human promotion payload', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('8/P7/8/8/8/8/8/k6K w - - 0 1');
  data.savedGames['chess:single:free'] = savedGame(
    before, 'single', null, [], { from: 'a7', to: 'a8' },
  );
  saveAppData(storage, data);

  render(<GameScreen gameId="chess" mode="single" npcDifficulty="practice" storage={storage} />);
  expect(screen.getByRole('dialog', { name: '選擇升變棋子' })).toBeVisible();
});

it('restores a local black-player promotion payload', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('7k/8/8/8/8/8/p7/7K b - - 0 1');
  data.savedGames['chess:local-two-player:free'] = savedGame(
    before, 'local-two-player', null, [], { from: 'a2', to: 'a1' },
  );
  saveAppData(storage, data);

  render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  expect(screen.getByRole('dialog', { name: '選擇升變棋子' })).toBeVisible();
});

it.each([
  ['tampered destination', { from: 'a7', to: 'h8' }],
  ['malformed square', { from: 'a7', to: 'a9' }],
  ['expired coordinates', { from: 'a6', to: 'a7' }],
])('ignores a $s pending promotion payload', (_name, pendingPromotion) => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const before = chessState('8/P7/8/8/8/8/8/k6K w - - 0 1');
  data.savedGames['chess:local-two-player:free'] = savedGame(
    before, 'local-two-player', null, [], pendingPromotion,
  );
  saveAppData(storage, data);

  render(<GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  expect(screen.queryByRole('dialog', { name: '選擇升變棋子' })).not.toBeInTheDocument();
  expect(screen.getByLabelText(/a7.*白方小兵棋/)).toBeVisible();
  expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    .savedGames['chess:local-two-player:free'].pendingPromotion).toEqual(pendingPromotion);
});

it('clears restored pending promotion through undo, restart, and route exit', () => {
  const before = chessState('8/P7/8/8/8/8/8/k6K w - - 0 1');
  const makeStorage = () => {
    const storage = new MemoryStorage();
    const data = createDefaultAppData();
    data.savedGames['chess:local-two-player:free'] = savedGame(
      before, 'local-two-player', null, [], { from: 'a7', to: 'a8' },
    );
    saveAppData(storage, data);
    return storage;
  };
  const pendingValue = (storage: MemoryStorage) => JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    .savedGames['chess:local-two-player:free'].pendingPromotion;

  const undoStorage = makeStorage();
  const undoView = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={undoStorage} />,
  );
  fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
  expect(pendingValue(undoStorage)).toBeUndefined();
  expect(screen.queryByRole('dialog', { name: '選擇升變棋子' })).not.toBeInTheDocument();
  undoView.unmount();

  const restartStorage = makeStorage();
  const restartView = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={restartStorage} />,
  );
  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  fireEvent.click(screen.getByRole('button', { name: '重新開始' }));
  expect(pendingValue(restartStorage)).toBeUndefined();
  restartView.unmount();

  const exitStorage = makeStorage();
  const onExit = vi.fn();
  render(
    <GameScreen
      gameId="chess"
      mode="local-two-player"
      npcDifficulty="practice"
      storage={exitStorage}
      onExit={onExit}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));
  expect(pendingValue(exitStorage)).toBeUndefined();
  expect(onExit).toHaveBeenCalledOnce();
});

it('restores and isolates Chess saves across mode and lesson slots', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  const local = chessState('7k/8/8/8/8/8/R7/K7 w - - 0 1');
  const single = chessState('7k/8/8/8/8/R7/8/K7 w - - 0 1');
  const lesson = chessState('7k/8/8/8/R7/8/8/K7 w - - 0 1');
  data.savedGames['chess:local-two-player:free'] = savedGame(local, 'local-two-player');
  data.savedGames['chess:single:free'] = savedGame(single, 'single');
  data.savedGames['chess:local-two-player:chess-moves'] = savedGame(lesson, 'local-two-player', 'chess-moves');
  saveAppData(storage, data);

  const view = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  expect(screen.getByLabelText(/a2.*白方城堡棋/)).toBeVisible();
  view.unmount();
  render(<GameScreen gameId="chess" mode="single" npcDifficulty="practice" storage={storage} />);
  expect(screen.getByLabelText(/a3.*白方城堡棋/)).toBeVisible();
});

it('returns an NPC reply and undoes both plies to the previous white turn', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const initial = chessRules.initialState();
  render(<GameScreen gameId="chess" mode="single" npcDifficulty="practice" storage={storage} />);

  moveBySquares('e2', 'e4');
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('白方輪到你')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: '悔棋' }));
  expect(loadSaved(storage, 'chess:single:free')).toEqual(initial);
});

it('locks local Chess during handoff and supports pause, hint, check notice, and restart', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['chess:local-two-player:free'] = savedGame(
    chessState('7k/8/8/8/8/8/R7/K7 w - - 0 1'), 'local-two-player',
  );
  saveAppData(storage, data);
  render(<GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '小兔子提示' })); });
  expect(screen.getAllByLabelText(/可以走到這裡/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  expect(screen.getByRole('dialog', { name: '棋局暫停' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '繼續玩' }));

  moveBySquares('a2', 'a8');
  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.getByText(/國王被將軍/)).toBeVisible();
  await act(async () => vi.advanceTimersByTime(2_000));
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('shows a Chess-specific checkmate winner and replays from the initial position', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['chess:local-two-player:free'] = savedGame(
    chessState('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), 'local-two-player',
  );
  saveAppData(storage, data);
  render(<GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  expect(screen.getByRole('status', { name: '棋局結束' })).toHaveTextContent('白方獲勝');
  expect(screen.getAllByRole('gridcell').every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '再玩一次' }));
  expect(loadSaved(storage, 'chess:local-two-player:free')).toEqual(chessRules.initialState());
  expect(screen.getAllByLabelText(/白方.*棋/)).toHaveLength(16);
});

it('uses a 48px direct board at 390px and compact 48px controls below it', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  const direct = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  const board = screen.getByRole('grid', { name: '西洋棋城堡棋盤' });
  expect(board).toHaveClass('chess-board', 'board-target-48');
  expect(board).toHaveAttribute('data-target-cell-size', '48px');
  direct.unmount();

  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
  const compact = render(
    <GameScreen gameId="chess" mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  expect(screen.getByRole('group', { name: '西洋棋棋盤總覽' })).toBeVisible();
  const pieces = screen.getAllByRole('button', { name: /選擇白方.*棋/ });
  expect(pieces).toHaveLength(16);
  expect(pieces.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);
  fireEvent.click(pieces.find((button) => button.getAttribute('aria-label')?.includes('e2'))!);
  const moves = screen.getAllByRole('button', { name: /移動到.*格/ });
  expect(moves.length).toBeGreaterThan(0);
  expect(moves.every((button) => button.getAttribute('data-target-size') === '48px')).toBe(true);
  expect(compact.container.querySelectorAll('.compact-chess-overview-cell')).toHaveLength(64);
});
