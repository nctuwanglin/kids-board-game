import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { loadAppData, saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { GameScreen } from '../../src/features/play/GameScreen';
import {
  createReversiState,
  reversiRules,
  reversiStateFromRows,
  type ReversiState,
} from '../../src/games/reversi/rules';

const STORAGE_KEY = 'qiqi-forest:v1';
const appCss = readFileSync('src/app/app.css', 'utf8');

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  getCalls = 0;
  setCalls = 0;

  getItem(key: string): string | null {
    this.getCalls += 1;
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.setCalls += 1;
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

afterEach(() => {
  vi.useRealTimers();
});

it('shows a friendly offline status and removes it when connection returns', () => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  render(<App storage={new MemoryStorage()} />);

  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  fireEvent(window, new Event('offline'));
  expect(screen.getByRole('status')).toHaveTextContent('已下載的遊戲仍可繼續玩');
  expect(screen.getByRole('status')).not.toHaveTextContent(/Error|failed|network/i);

  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  fireEvent(window, new Event('online'));
  expect(screen.queryByText(/已下載的遊戲仍可繼續玩/)).not.toBeInTheDocument();
});

it('shows offline status when the startup connectivity probe fails despite navigator reporting online', async () => {
  const checkConnectivity = vi.fn().mockRejectedValue(new TypeError('offline'));
  vi.stubGlobal('fetch', checkConnectivity);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });

  render(<App storage={new MemoryStorage()} />);

  await waitFor(() => expect(checkConnectivity).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('status')).toHaveTextContent('已下載的遊戲仍可繼續玩');
  vi.unstubAllGlobals();
});

it('stops connectivity probes after a successful online startup check', async () => {
  vi.useFakeTimers();
  const checkConnectivity = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', checkConnectivity);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });

  render(<App storage={new MemoryStorage()} />);

  await act(async () => { await Promise.resolve(); });
  const startupCalls = checkConnectivity.mock.calls.length;
  expect(startupCalls).toBeGreaterThan(0);
  await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
  expect(checkConnectivity).toHaveBeenCalledTimes(startupCalls);
  vi.unstubAllGlobals();
});

it('retries a non-OK connectivity response', async () => {
  vi.useFakeTimers();
  const checkConnectivity = vi.fn().mockResolvedValue({ ok: false });
  vi.stubGlobal('fetch', checkConnectivity);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });

  render(<App storage={new MemoryStorage()} />);

  await act(async () => { await Promise.resolve(); });
  const startupCalls = checkConnectivity.mock.calls.length;
  expect(startupCalls).toBeGreaterThan(0);
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(checkConnectivity).toHaveBeenCalledTimes(startupCalls + 1);
  vi.unstubAllGlobals();
});

it('clears remembered offline state after connectivity returns without an online event', async () => {
  vi.useFakeTimers();
  const checkConnectivity = vi.fn().mockRejectedValue(new TypeError('offline'));
  vi.stubGlobal('fetch', checkConnectivity);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  const firstLoad = render(<App storage={new MemoryStorage()} />);

  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  fireEvent(window, new Event('offline'));
  expect(screen.getByRole('status')).toHaveTextContent('已下載的遊戲仍可繼續玩');

  firstLoad.unmount();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  render(<App storage={new MemoryStorage()} />);
  expect(screen.getByRole('status')).toHaveTextContent('已下載的遊戲仍可繼續玩');

  checkConnectivity.mockResolvedValue({ ok: true });
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(screen.queryByText(/已下載的遊戲仍可繼續玩/)).not.toBeInTheDocument();
  vi.unstubAllGlobals();
});

it('keeps one connectivity probe in flight and aborts it on unmount', async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  sessionStorage.setItem('qiqi-forest:offline', 'true');
  const signals: AbortSignal[] = [];
  const checkConnectivity = vi.fn((_url: string, options?: RequestInit) => {
    const signal = options?.signal;
    if (signal) signals.push(signal);
    return new Promise<Response>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
  });
  vi.stubGlobal('fetch', checkConnectivity);

  const view = render(<App storage={new MemoryStorage()} />);
  await act(async () => { await Promise.resolve(); });
  expect(checkConnectivity).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(4_000); });
  expect(checkConnectivity).toHaveBeenCalledTimes(1);

  view.unmount();
  expect(signals).toHaveLength(1);
  expect(signals[0]?.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(checkConnectivity).toHaveBeenCalledTimes(1);
  sessionStorage.removeItem('qiqi-forest:offline');
  vi.unstubAllGlobals();
});

it('retries a connectivity probe after its timeout', async () => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  const checkConnectivity = vi.fn((_url: string, options?: RequestInit) => new Promise<Response>(
    (_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => {
        reject(new DOMException('timed out', 'AbortError'));
      });
    },
  ));
  vi.stubGlobal('fetch', checkConnectivity);

  render(<App storage={new MemoryStorage()} />);

  await act(async () => { await Promise.resolve(); });
  expect(checkConnectivity).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
  expect(checkConnectivity).toHaveBeenCalledTimes(2);
  vi.unstubAllGlobals();
});

it('keeps coaching visible, speaks only after interaction, and respects voice off immediately', async () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  const voice = { lang: 'zh-TW', name: '測試語音' } as SpeechSynthesisVoice;
  class Utterance extends EventTarget {
    lang = '';
    voice: SpeechSynthesisVoice | null = null;
    constructor(readonly text: string) { super(); }
  }
  Object.defineProperty(globalThis, 'speechSynthesis', {
    configurable: true,
    value: { cancel, getVoices: () => [voice], speak },
  });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: Utterance,
  });
  const settings = createDefaultAppData().settings;
  const view = render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      settings={settings}
      storage={new MemoryStorage()}
    />,
  );

  expect(screen.getByText('把棋放到珊瑚色的小果子上。')).toBeVisible();
  expect(speak).not.toHaveBeenCalled();

  const hint = screen.getByRole('button', { name: '小兔子提示' });
  fireEvent.pointerDown(hint);
  fireEvent.click(hint);
  expect(screen.getByText('小兔子正在幫你想一步好棋…')).toBeVisible();
  expect(await screen.findByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(speak).toHaveBeenCalledTimes(1);
  expect(speak.mock.calls[0]?.[0]).toMatchObject({
    text: '試著把這顆棋放到亮亮的格子', lang: 'zh-TW', voice,
  });

  view.rerender(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      settings={{ ...settings, voice: false }}
      storage={new MemoryStorage()}
    />,
  );
  fireEvent.pointerDown(hint);
  fireEvent.click(hint);
  expect(speak).toHaveBeenCalledTimes(1);

  Reflect.deleteProperty(globalThis, 'speechSynthesis');
  Reflect.deleteProperty(globalThis, 'SpeechSynthesisUtterance');
});

function seedSavedGame(
  storage: MemoryStorage,
  key: string,
  state: ReversiState,
  mode: 'single' | 'local-two-player',
  lessonId: 'reversi-moves-4' | null = null,
  history: readonly ReversiState[] = [],
) {
  const data = createDefaultAppData();
  data.savedGames[key] = {
    mode,
    lessonId,
    state: reversiRules.serialize(state),
    history: history.map((historyState) => reversiRules.serialize(historyState)),
  };
  saveAppData(storage, data);
}

function discCounts() {
  return {
    black: screen.queryAllByLabelText(/黑棋$/).length,
    white: screen.queryAllByLabelText(/白棋$/).length,
  };
}

it('opens mode selection for the Reversi kingdom', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));

  expect(screen.getByRole('button', { name: '選關卡／自由對局' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
});

it('shows the automatic recommendation and starts 8×8 free play', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));

  expect(screen.getByRole('heading', { name: '小兔子幫你選好了' })).toBeVisible();
  expect(screen.getByText('這是剛剛好的挑戰，下一局才會調整。')).toBeVisible();
  expect(screen.queryByRole('button', { name: /一起練習/ })).not.toBeInTheDocument();
  expect(screen.getByText('動動腦')).toBeVisible();
  expect(screen.queryByRole('button', { name: /小小高手/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: '選關卡／自由對局' }));
  await user.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
  expect(screen.getByRole('heading', { name: '黑白竹谷棋局' })).toBeVisible();
  expect(within(screen.getByRole('grid', { name: '黑白棋棋盤' })).getAllByRole('gridcell')).toHaveLength(64);
});

it('starts the first 4×4 lesson through the production App flow', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: /黑白棋子認識站/ }));

  expect(screen.getByRole('button', { name: /白棋/ })).toBeVisible();
  expect(within(screen.getByRole('grid', { name: '黑白棋棋盤' })).getAllByRole('gridcell')).toHaveLength(16);
});

it('does not complete or unlock the first Reversi lesson when the child exits without moving', async () => {
  const storage = new MemoryStorage();
  const user = userEvent.setup();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: /黑白棋子認識站/ }));
  expect(loadAppData(storage).data.progress.reversi?.completedLessons ?? []).toEqual([]);

  await user.click(screen.getByRole('button', { name: /回森林地圖/ }));
  expect(loadAppData(storage).data.progress.reversi?.completedLessons ?? []).toEqual([]);
  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  expect(screen.getByRole('button', { name: /4×4 移動小教室/ })).toBeDisabled();
});

it('reinitializes the production GameScreen when switching from free play to lesson', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  render(<App storage={storage} />);

  fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));

  fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  fireEvent.click(screen.getByRole('button', { name: /黑白棋子認識站/ }));

  expect(within(screen.getByRole('grid', { name: '黑白棋棋盤' })).getAllByRole('gridcell')).toHaveLength(16);
  expect(discCounts()).toEqual({ black: 2, white: 2 });
});

it('opens production Xiangqi modes instead of falling back to Reversi or an arrival placeholder', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /將軍竹林/ }));

  expect(screen.getByRole('heading', { name: '象棋要怎麼玩？' })).toBeVisible();
  expect(screen.getByRole('button', { name: '選關卡／自由對局' })).toBeVisible();
  expect(screen.getByRole('button', { name: '兩個人輪流玩' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: '抵達將軍竹林' })).not.toBeInTheDocument();
  expect(screen.queryByRole('grid', { name: '黑白棋棋盤' })).not.toBeInTheDocument();
});

it('shows a visible labeled picture cue for the recommended difficulty and game tools', async () => {
  const user = userEvent.setup();
  const app = render(<App storage={new MemoryStorage()} />);
  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));

  expect(screen.getByRole('img', { name: '思考松果' })).toBeVisible();
  expect(screen.queryByRole('img', { name: '練習樹苗' })).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: '高手山峰' })).not.toBeInTheDocument();

  app.unmount();
  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />);
  expect(screen.getByRole('img', { name: '提示燈籠' })).toBeVisible();
  expect(screen.getByRole('img', { name: '悔棋腳印' })).toBeVisible();
  expect(screen.getByRole('img', { name: '暫停樹樁' })).toBeVisible();
});

it('shows the fixed parent difficulty instead of applying an automatic recommendation', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.settings.npcDifficulty = 'practice';
  data.autoDifficulty.reversi = { level: 'expert' };
  saveAppData(storage, data);
  const user = userEvent.setup();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));

  expect(screen.getByRole('heading', { name: '家長已選好難度' })).toBeVisible();
  expect(screen.getByText('每一局都用一起練習。')).toBeVisible();
  expect(screen.getByText('一起練習')).toBeVisible();
  expect(screen.queryByRole('button', { name: /小小高手/ })).not.toBeInTheDocument();
});

it('disables locked lessons, keeps free play open, and shows the next pictorial step', async () => {
  const user = userEvent.setup();
  render(<App storage={new MemoryStorage()} />);

  await user.click(screen.getByRole('button', { name: /城堡山谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  expect(screen.getByRole('button', { name: /城堡棋子認識站/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: /三種走法小教室/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /守護國王迷你局/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /8×8 完整對局/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /8×8 自由對局/ })).toBeEnabled();
  expect(screen.getByRole('img', { name: '下一堂課路標' })).toBeVisible();
  expect(screen.getByText('先完成「城堡棋子認識站」，下一堂課就會亮起來。')).toBeVisible();
});

it('completes the first Reversi lesson exactly once after a legal move and keeps it unlocked on exit', async () => {
  const storage = new MemoryStorage();
  const user = userEvent.setup();
  render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
  await user.click(screen.getByRole('button', { name: /黑白棋子認識站/ }));
  await user.click(screen.getByRole('button', { name: /白棋/ }));
  expect(loadAppData(storage).data.progress.reversi?.completedLessons ?? []).toEqual([]);
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(loadAppData(storage).data.progress.reversi?.completedLessons).toEqual(['reversi-pieces']);
  expect(loadAppData(storage).data.rewards.unlocked).toEqual(['panda-leaf']);
  expect(screen.getByText(/新貼紙來了：熊貓竹葉/)).toBeVisible();
  expect(screen.getByRole('button', { name: '關閉貼紙提示' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: '關閉貼紙提示' }));
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();
  expect(loadAppData(storage).data.gameSummaries).toEqual([]);

  await user.click(screen.getByRole('button', { name: /回森林地圖/ }));
  expect(loadAppData(storage).data.progress.reversi?.completedLessons).toEqual(['reversi-pieces']);
  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: '兩個人輪流玩' }));

  expect(screen.getByRole('button', { name: /4×4 移動小教室/ })).toBeEnabled();
});

it('awards the first free independent move but never counts an automatic NPC move', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['reversi:single:free'] = {
    mode: 'single',
    lessonId: null,
    state: reversiRules.serialize(reversiStateFromRows([
      '........', '........', '........', '...WB...',
      '...BW...', '........', '........', '........',
    ], 'second')),
    history: [],
    sessionId: 'npc-opens',
    difficulty: 'practice',
    hintCount: 0,
  };
  saveAppData(storage, data);
  const user = userEvent.setup();
  render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);

  await waitFor(() => expect(screen.getByText('森林夥伴下好囉，換你試試看。')).toBeVisible());
  expect(loadAppData(storage).data.rewards.unlocked).not.toContain('rabbit-footprint');

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(loadAppData(storage).data.rewards.unlocked).toContain('rabbit-footprint');
  expect(screen.getByText(/新貼紙來了：小兔子第一步/)).toBeVisible();
});

it('silently persists legacy reconciliation once when GameScreen is mounted directly', async () => {
  const storage = new MemoryStorage();
  const legacy = createDefaultAppData();
  legacy.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 0 };
  saveAppData(storage, legacy);

  const first = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  await waitFor(() => expect(storage.setCalls).toBe(2));
  expect(loadAppData(storage).data.rewards.unlocked).toEqual(['panda-leaf']);
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();

  first.unmount();
  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  expect(storage.setCalls).toBe(2);
  expect(loadAppData(storage).data.rewards.unlocked).toEqual(['panda-leaf']);
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();
});

it('starts a movement lesson, highlights legal cells, saves and undoes', async () => {
  const storage = new MemoryStorage();
  const progress = createDefaultAppData();
  progress.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 0 };
  saveAppData(storage, progress);
  const user = userEvent.setup();
  const props = {
    mode: 'local-two-player' as const,
    npcDifficulty: 'practice' as const,
    initialLesson: 'reversi-moves-4' as const,
    storage,
  };
  render(<GameScreen {...props} />);

  await user.click(screen.getByRole('button', { name: /白棋/ }));
  const legalCells = screen.getAllByLabelText('可以走到這裡');
  expect(legalCells.length).toBeGreaterThan(0);

  await user.click(legalCells[0]);
  expect(storage.getItem(STORAGE_KEY)).toContain('savedGames');
  const savedData = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(savedData.progress.reversi.completedLessons).toContain('reversi-moves-4');

  await user.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
});

it('persists one complete summary for a terminal session and never appends it again on reload', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.gameSummaries = [
    {
      id: 'old-1', gameId: 'reversi', mode: 'single', activity: { type: 'free' },
      result: 'win', hints: 0, difficulty: 'thinking', completedAt: 100,
    },
    {
      id: 'old-2', gameId: 'reversi', mode: 'single', activity: { type: 'free' },
      result: 'win', hints: 1, difficulty: 'thinking', completedAt: 200,
    },
  ];
  data.savedGames['reversi:single:free'] = {
    mode: 'single',
    lessonId: null,
    state: reversiRules.serialize(reversiStateFromRows([
      'BBBB', 'BBBB', 'BBBB', 'BBBB',
    ], 'first')),
    history: [],
    sessionId: 'terminal-session',
    difficulty: 'practice',
    hintCount: 2,
  };
  saveAppData(storage, data);

  const first = render(
    <GameScreen
      mode="single"
      npcDifficulty="expert"
      now={() => 300}
      storage={storage}
    />,
  );

  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(3));
  const saved = loadAppData(storage).data;
  expect(saved.gameSummaries[2]).toMatchObject({
    gameId: 'reversi',
    mode: 'single',
    activity: { type: 'free' },
    result: 'win',
    hints: 2,
    difficulty: 'practice',
    completedAt: 300,
  });
  expect(saved.gameSummaries[2]?.id).toContain('terminal-session');
  expect(saved.autoDifficulty.reversi?.level).toBe('expert');
  expect(saved.rewards.unlocked).toEqual(['patient-acorn']);
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();

  first.unmount();
  render(
    <GameScreen
      mode="single"
      npcDifficulty="expert"
      now={() => 999}
      storage={storage}
    />,
  );
  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(3));
  expect(loadAppData(storage).data.gameSummaries[2]?.completedAt).toBe(300);
  expect(loadAppData(storage).data.rewards.unlocked).toEqual(['patient-acorn']);

  fireEvent.click(screen.getByRole('button', { name: '再玩一次' }));
  const replay = loadAppData(storage).data.savedGames['reversi:single:free'] as Record<string, unknown>;
  expect(replay.sessionId).not.toBe('terminal-session');
  expect(loadAppData(storage).data.gameSummaries).toHaveLength(3);
});

it('awards the fourth lesson, kingdom milestone and first terminal once across reload', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.progress.reversi = {
    completedLessons: ['reversi-pieces', 'reversi-moves-4', 'reversi-mini-6'],
    hintCount: 0,
  };
  data.savedGames['reversi:local-two-player:reversi-full-8'] = {
    mode: 'local-two-player',
    lessonId: 'reversi-full-8',
    state: reversiRules.serialize(reversiStateFromRows([
      'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB',
      'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB',
    ], 'first')),
    history: [],
    sessionId: 'kingdom-terminal',
    difficulty: 'thinking',
    hintCount: 0,
  };
  saveAppData(storage, data);

  const first = render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="thinking"
      initialLesson="reversi-full-8"
      storage={storage}
    />,
  );

  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(1));
  expect(loadAppData(storage).data.progress.reversi?.completedLessons).toEqual([
    'reversi-pieces', 'reversi-moves-4', 'reversi-mini-6', 'reversi-full-8',
  ]);
  expect(loadAppData(storage).data.rewards.unlocked).toEqual([
    'panda-leaf', 'bamboo-flip', 'moon-disc',
    'black-white-grove', 'panda-bamboo', 'patient-acorn',
  ]);
  const feedback = screen.getByText(/新貼紙來了：黑白樹林、熊貓竹林、耐心橡果/);
  expect(feedback).toBeVisible();

  first.unmount();
  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="thinking"
      initialLesson="reversi-full-8"
      storage={storage}
    />,
  );
  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(1));
  expect(loadAppData(storage).data.rewards.unlocked).toEqual([
    'panda-leaf', 'bamboo-flip', 'moon-disc',
    'black-white-grove', 'panda-bamboo', 'patient-acorn',
  ]);
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();
});

it('persists a terminal draw and the session hint snapshot through the real Reversi rules', async () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['reversi:local-two-player:free'] = {
    mode: 'local-two-player',
    lessonId: null,
    state: reversiRules.serialize(reversiStateFromRows([
      'BWBWBWBW', 'WBWBWBWB', 'BWBWBWBW', 'WBWBWBWB',
      'BWBWBWBW', 'WBWBWBWB', 'BWBWBWBW', 'WBWBWBWB',
    ], 'first')),
    history: [],
    sessionId: 'draw-session',
    difficulty: 'thinking',
    hintCount: 4,
  };
  saveAppData(storage, data);

  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="expert"
      now={() => 400}
      storage={storage}
    />,
  );

  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(1));
  expect(loadAppData(storage).data.gameSummaries[0]).toEqual({
    id: 'game-summary:draw-session',
    gameId: 'reversi',
    mode: 'local-two-player',
    activity: { type: 'free' },
    result: 'draw',
    hints: 4,
    difficulty: 'thinking',
    completedAt: 400,
  });
  expect(screen.getByText(/新貼紙來了：耐心橡果/)).toBeVisible();
});

it('keeps the saved opening difficulty for an in-progress reloaded session', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['reversi:single:free'] = {
    mode: 'single',
    lessonId: null,
    state: reversiRules.serialize(reversiRules.initialState()),
    history: [],
    sessionId: 'in-progress-session',
    difficulty: 'practice',
    hintCount: 0,
  };
  saveAppData(storage, data);

  render(<GameScreen mode="single" npcDifficulty="expert" storage={storage} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);

  const saved = loadAppData(storage).data.savedGames['reversi:single:free'] as Record<string, unknown>;
  expect(saved.difficulty).toBe('practice');
});

it('does not record an abandoned game when the child exits before terminal', async () => {
  const storage = new MemoryStorage();
  const user = userEvent.setup();
  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="thinking"
      storage={storage}
    />,
  );

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  await user.click(screen.getByRole('button', { name: /回森林地圖/ }));

  expect(loadAppData(storage).data.gameSummaries).toEqual([]);
});

it('keeps the board unchanged and gives polite feedback for an illegal cell', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const { container } = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  const blackCount = screen.getAllByLabelText(/黑棋$/).length;

  await user.click(screen.getByLabelText('第 1 列第 1 格，空格'));

  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(blackCount);
  expect(screen.getByText('這裡還不能放，看看珊瑚色的小果子。')).toBeVisible();
  expect(container.querySelector('.board-cell.shake-odd')).toBe(screen.getByLabelText('第 1 列第 1 格，空格'));
  expect(container.querySelectorAll('.legal-cell.flash-odd')).toHaveLength(4);
});

it('uses the rabbit hint to reveal a legal destination and records it', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );

  await user.click(screen.getByRole('button', { name: '小兔子提示' }));

  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);
  expect(screen.getByText('試著把這顆棋放到亮亮的格子')).toBeVisible();
  expect(storage.getItem(STORAGE_KEY)).toContain('"hintCount":1');
});

it('removes the rabbit hint from view and availability when parent move hints are off', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.settings.moveHints = false;
  saveAppData(storage, data);

  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  expect(screen.queryByRole('button', { name: '小兔子提示' })).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: '提示燈籠' })).not.toBeInTheDocument();
});

it('does not read or reconcile stale storage when the App provides the current data source', () => {
  const storage = new MemoryStorage();
  const stale = createDefaultAppData();
  stale.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 0 };
  saveAppData(storage, stale);
  storage.getCalls = 0;
  storage.setCalls = 0;
  const current = createDefaultAppData();
  current.settings.moveHints = false;

  render(
    <GameScreen
      data={current}
      mode="local-two-player"
      npcDifficulty="practice"
      storage={storage}
    />,
  );

  expect(storage.getCalls).toBe(0);
  expect(storage.setCalls).toBe(0);
  expect(screen.queryByRole('button', { name: '小兔子提示' })).not.toBeInTheDocument();
});

it('pauses the board until the child chooses to continue', async () => {
  const user = userEvent.setup();
  render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  await user.click(screen.getByRole('button', { name: '暫停' }));

  expect(screen.getByRole('dialog', { name: '棋局暫停' })).toBeVisible();
  expect(screen.getByRole('button', { name: '繼續玩' })).toBeVisible();
  expect(screen.getByRole('button', { name: '重新開始' })).toBeVisible();
  expect(screen.getByRole('button', { name: '回森林地圖' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: '繼續玩' }));
  expect(screen.queryByRole('dialog', { name: '棋局暫停' })).not.toBeInTheDocument();
});

it('shows the local player handoff and rotates only when the setting is enabled', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.settings.rotateTwoPlayerBoard = true;
  saveAppData(storage, data);
  const rotatedRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getByText('白棋輪到你')).toBeVisible();
  expect(rotatedRender.container.querySelector('.reversi-board')).toHaveClass('board-rotated');
  expect(screen.getByRole('grid', { name: '黑白棋棋盤，第二位玩家方向' }))
    .toHaveAttribute('data-board-orientation', 'second-player');
  expect(rotatedRender.container.querySelectorAll(
    '.board-rotated .board-readable-content',
  ).length).toBeGreaterThan(0);

  rotatedRender.unmount();
  const fixedRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(fixedRender.container.querySelector('.reversi-board')).not.toHaveClass('board-rotated');

  fixedRender.unmount();
  const singleData = createDefaultAppData();
  singleData.settings.rotateTwoPlayerBoard = true;
  const singleRender = render(
    <GameScreen
      data={singleData}
      mode="single"
      npcDifficulty="practice"
      storage={new MemoryStorage()}
    />,
  );
  expect(singleRender.container.querySelector('.reversi-board')).not.toHaveClass('board-rotated');
});

it('locks input for the NPC reply and single-player undo removes both moves', async () => {
  const user = userEvent.setup();
  render(
    <GameScreen mode="single" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);

  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();

  await waitFor(() => {
    expect(screen.getByText('黑棋輪到你')).toBeVisible();
    expect(screen.queryByText('森林夥伴正在想')).not.toBeInTheDocument();
  });
  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);

  await user.click(screen.getByRole('button', { name: '悔棋' }));
  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(2);
  expect(screen.getAllByLabelText(/白棋$/)).toHaveLength(2);
});

it('restores the last completed local move after reload', async () => {
  const user = userEvent.setup();
  const storage = new MemoryStorage();
  const firstRender = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );

  await user.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const blackCount = screen.getAllByLabelText(/黑棋$/).length;
  const whiteCount = screen.getAllByLabelText(/白棋$/).length;
  firstRender.unmount();

  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />);

  expect(screen.getAllByLabelText(/黑棋$/)).toHaveLength(blackCount);
  expect(screen.getAllByLabelText(/白棋$/)).toHaveLength(whiteCount);
  expect(screen.getByText('白棋輪到你')).toBeVisible();
});

it('restores an NPC-owned turn locked and resumes the reply after reload', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const firstRender = render(
    <GameScreen mode="single" npcDifficulty="practice" storage={storage} />,
  );
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  firstRender.unmount();

  render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();

  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
});

it('lets the NPC move again when a pass keeps the turn on second', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  seedSavedGame(storage, 'reversi:single:free', reversiStateFromRows([
    'WWWW',
    'WWWW',
    'WWBB',
    'WB..',
  ], 'second'), 'single');
  render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);

  expect(screen.getByText('森林夥伴正在想')).toBeVisible();
  await act(async () => vi.advanceTimersByTime(250));
  expect(discCounts().black + discCounts().white).toBe(15);
  expect(screen.getByText('森林夥伴正在想')).toBeVisible();

  await act(async () => vi.advanceTimersByTime(250));
  expect(discCounts().black + discCounts().white).toBe(16);
  expect(screen.queryByText('森林夥伴正在想')).not.toBeInTheDocument();
});

it('does not schedule the NPC when a pass keeps the turn on first', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  seedSavedGame(storage, 'reversi:single:free', reversiStateFromRows([
    'BBBB',
    'BBBB',
    'BBWW',
    'BW..',
  ], 'first'), 'single');
  render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);

  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
  const afterChild = discCounts();

  await act(async () => vi.advanceTimersByTime(1_000));
  expect(discCounts()).toEqual(afterChild);
});

it('cancels an NPC callback while paused and resumes from ownership on continue', async () => {
  vi.useFakeTimers();
  render(<GameScreen mode="single" npcDifficulty="practice" storage={new MemoryStorage()} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const afterChild = discCounts();

  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  await act(async () => vi.advanceTimersByTime(1_000));
  expect(discCounts()).toEqual(afterChild);

  fireEvent.click(screen.getByRole('button', { name: '繼續玩' }));
  await act(async () => vi.advanceTimersByTime(250));
  expect(screen.getByText('黑棋輪到你')).toBeVisible();
  expect(discCounts().black + discCounts().white).toBe(6);
});

it('restart cancels the pending NPC callback and keeps the saved initial board', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  fireEvent.click(screen.getByRole('button', { name: '重新開始' }));

  expect(discCounts()).toEqual({ black: 2, white: 2 });
  await act(async () => vi.advanceTimersByTime(1_000));
  expect(discCounts()).toEqual({ black: 2, white: 2 });

  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(saved.savedGames['reversi:single:free'].state.board.join('')).toHaveLength(64);
  expect(saved.savedGames['reversi:single:free'].history).toHaveLength(0);
});

it('keeps local legal markers visible after handoff and locks the board for two seconds', async () => {
  vi.useFakeTimers();
  render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const afterFirst = discCounts();

  expect(screen.getByText('換你囉')).toBeVisible();
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();
  fireEvent.click(screen.getAllByRole('gridcell')[0]);
  expect(discCounts()).toEqual(afterFirst);

  await act(async () => vi.advanceTimersByTime(1_999));
  expect(screen.getAllByRole('gridcell')[0]).toBeDisabled();
  await act(async () => vi.advanceTimersByTime(1));
  expect(screen.getAllByRole('gridcell')[0]).not.toBeDisabled();
  expect(screen.getAllByLabelText('可以走到這裡').length).toBeGreaterThan(0);
});

it('stores and restores free, lesson and mode contexts independently', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  const localFree = render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />,
  );
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const freeCounts = discCounts();
  localFree.unmount();

  const lesson = render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /白棋/ }));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  lesson.unmount();

  const single = render(<GameScreen mode="single" npcDifficulty="practice" storage={storage} />);
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  single.unmount();

  const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(Object.keys(saved.savedGames)).toEqual(expect.arrayContaining([
    'reversi:local-two-player:free',
    'reversi:local-two-player:reversi-moves-4',
    'reversi:single:free',
  ]));

  render(<GameScreen mode="local-two-player" npcDifficulty="practice" storage={storage} />);
  expect(discCounts()).toEqual(freeCounts);
});

it('exposes the compact-phone 48px-cell CSS contract for an 8×8 board', () => {
  render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );

  expect(screen.getByRole('grid', { name: '黑白棋棋盤' })).toHaveClass(
    'board-size-8',
    'board-target-48',
  );
  expect(screen.getByRole('grid', { name: '黑白棋棋盤' })).toHaveAttribute(
    'data-target-cell-size',
    '48px',
  );
  expect(appCss).toContain('@media (min-width: 800px)');
  expect(appCss).toContain('--target-board-size: calc(');
  expect(appCss).toMatch(
    /@media \(max-width: 479px\)[\s\S]*?\.reversi-board\.board-target-48 \{[\s\S]*?--board-border-size: 3px;[\s\S]*?width: min\(100%, var\(--target-board-size\)\);/,
  );
});

it('changes the shake animation marker on every illegal attempt without changing state', () => {
  render(
    <GameScreen mode="local-two-player" npcDifficulty="practice" storage={new MemoryStorage()} />,
  );
  const board = screen.getByRole('grid', { name: '黑白棋棋盤' });
  const illegalCell = screen.getByLabelText('第 1 列第 1 格，空格');
  const initial = discCounts();

  fireEvent.click(illegalCell);
  const firstMarker = board.getAttribute('data-shake-marker');
  fireEvent.click(illegalCell);
  const secondMarker = board.getAttribute('data-shake-marker');

  expect(firstMarker).not.toBe(secondMarker);
  expect(discCounts()).toEqual(initial);
});

it('locks terminal Reversi undo at the button and handler while keeping one immutable summary', async () => {
  const storage = new MemoryStorage();
  seedSavedGame(storage, 'reversi:single:reversi-moves-4', reversiStateFromRows([
    'BBBB',
    'BBBB',
    'BBWW',
    'BW..',
  ], 'first'), 'single', 'reversi-moves-4');
  const first = render(
    <GameScreen
      mode="single"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: /白棋/ }));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(discCounts().black + discCounts().white).toBe(15);
  fireEvent.click(screen.getByRole('button', { name: /白棋/ }));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  expect(discCounts().black + discCounts().white).toBe(16);

  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(1));
  expect(loadAppData(storage).data.gameSummaries[0]).toMatchObject({
    gameId: 'reversi',
    mode: 'single',
    activity: { type: 'lesson', lessonId: 'reversi-moves-4' },
    result: 'win',
    hints: 0,
    difficulty: 'practice',
  });
  const terminalSave = loadAppData(storage).data.savedGames[
    'reversi:single:reversi-moves-4'
  ];
  const undo = screen.getByRole('button', { name: '悔棋' });
  expect(undo).toBeDisabled();
  fireEvent.click(undo);
  (undo as HTMLButtonElement).disabled = false;
  fireEvent.click(undo);

  expect(discCounts().black + discCounts().white).toBe(16);
  expect(screen.getByRole('status', { name: '棋局結束' })).toBeVisible();
  expect(loadAppData(storage).data.savedGames['reversi:single:reversi-moves-4'])
    .toEqual(terminalSave);
  expect(loadAppData(storage).data.gameSummaries).toHaveLength(1);

  first.unmount();
  render(
    <GameScreen
      mode="single"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );
  await waitFor(() => expect(loadAppData(storage).data.gameSummaries).toHaveLength(1));
  expect(screen.getByRole('button', { name: '悔棋' })).toBeDisabled();
});

it('locks undo after retained NPC turns reach a terminal human loss', async () => {
  vi.useFakeTimers();
  const storage = new MemoryStorage();
  seedSavedGame(
    storage,
    'reversi:single:reversi-moves-4',
    reversiStateFromRows([
      'WWWW',
      'WWWW',
      'WWBB',
      'WB..',
    ], 'second'),
    'single',
    'reversi-moves-4',
    [createReversiState(4)],
  );
  render(
    <GameScreen
      mode="single"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );

  await act(async () => vi.advanceTimersByTime(250));
  await act(async () => vi.advanceTimersByTime(250));
  expect(discCounts().black + discCounts().white).toBe(16);
  const undo = screen.getByRole('button', { name: '悔棋' });
  expect(undo).toBeDisabled();
  fireEvent.click(undo);
  expect(discCounts()).toEqual({ black: 0, white: 16 });
  expect(loadAppData(storage).data.gameSummaries).toHaveLength(1);
  expect(loadAppData(storage).data.gameSummaries[0]).toMatchObject({
    gameId: 'reversi',
    mode: 'single',
    activity: { type: 'lesson', lessonId: 'reversi-moves-4' },
    result: 'loss',
    hints: 0,
    difficulty: 'practice',
  });
});

it('locks the lesson token during NPC ownership, pause and local handoff', () => {
  vi.useFakeTimers();
  const npcStorage = new MemoryStorage();
  seedSavedGame(
    npcStorage,
    'reversi:single:reversi-moves-4',
    reversiStateFromRows([
      'WWWW',
      'WWWW',
      'WWBB',
      'WB..',
    ], 'second'),
    'single',
    'reversi-moves-4',
  );
  const npcView = render(
    <GameScreen
      mode="single"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={npcStorage}
    />,
  );
  const npcToken = screen.getByRole('button', { name: /白棋/ });
  const npcMessage = screen.getByLabelText('小兔子教練').textContent;
  expect(npcToken).toBeDisabled();
  fireEvent.click(npcToken);
  expect(screen.queryAllByLabelText('可以走到這裡')).toHaveLength(0);
  expect(screen.getByLabelText('小兔子教練')).toHaveTextContent(npcMessage ?? '');
  npcView.unmount();

  const pausedView = render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={new MemoryStorage()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: '暫停' }));
  const pausedToken = screen.getByRole('button', { name: /白棋/ });
  expect(pausedToken).toBeDisabled();
  fireEvent.click(pausedToken);
  expect(screen.queryAllByLabelText('可以走到這裡')).toHaveLength(0);
  pausedView.unmount();

  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={new MemoryStorage()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /白棋/ }));
  fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
  const handoffToken = screen.getByRole('button', { name: /白棋/ });
  const handoffMessage = screen.getByLabelText('小兔子教練').textContent;
  expect(handoffToken).toBeDisabled();
  fireEvent.click(handoffToken);
  expect(screen.queryAllByLabelText('可以走到這裡')).toHaveLength(0);
  expect(screen.getByLabelText('小兔子教練')).toHaveTextContent(handoffMessage ?? '');
});

it('rejects mixed-size saved history and preserves unrelated save slots', () => {
  const storage = new MemoryStorage();
  const data = createDefaultAppData();
  data.savedGames['reversi:local-two-player:reversi-moves-4'] = {
    mode: 'local-two-player',
    lessonId: 'reversi-moves-4',
    state: reversiRules.serialize(reversiStateFromRows([
      'WWWW',
      'WWWW',
      'WWBB',
      'WB..',
    ], 'first')),
    history: [reversiRules.serialize(createReversiState(8))],
  };
  data.savedGames['reversi:single:free'] = { untouched: true };
  saveAppData(storage, data);

  render(
    <GameScreen
      mode="local-two-player"
      npcDifficulty="practice"
      initialLesson="reversi-moves-4"
      storage={storage}
    />,
  );

  expect(discCounts()).toEqual({ black: 2, white: 2 });
  expect(screen.getAllByRole('gridcell')).toHaveLength(16);
  const unchanged = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
  expect(unchanged.savedGames['reversi:single:free']).toEqual({ untouched: true });
});

it('starts the first unlocked lesson directly and highlights a recommended placement', async () => {
  const storage = new MemoryStorage();
  render(<App storage={storage} />);
  fireEvent.click(screen.getByRole('button', { name: /三子花園/ }));
  fireEvent.click(screen.getByRole('button', { name: /馬上開始玩/ }));
  expect(screen.getByText(/任務：/)).toBeVisible();
  expect(screen.getByRole('button', { name: '重聽語音提示' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: '小兔子提示' }));
  await waitFor(() => expect(document.querySelectorAll('.legal-cell.hint-cell')).toHaveLength(1));
});

it('reads and replays the visible coach prompt after start and mutes both audio paths', () => {
  const speak = vi.fn();
  const context = vi.fn();
  vi.stubGlobal('AudioContext', context);
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices: () => [] });
  vi.stubGlobal('SpeechSynthesisUtterance', class extends EventTarget {
    constructor(readonly text: string) { super(); }
  });
  try {
    const settings = createDefaultAppData().settings;
    const storage = new MemoryStorage();
    const game = (sound: boolean) => (
      <GameScreen startedByUser mode="local-two-player" npcDifficulty="practice"
        settings={{ ...settings, sound }} storage={storage} />
    );
    const view = render(game(true));
    expect(speak).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '重聽語音提示' }));
    expect(speak).toHaveBeenCalledTimes(2);
    expect(speak.mock.calls[1]?.[0].text).toBe('把棋放到珊瑚色的小果子上。');
    view.rerender(game(false));
    expect(screen.getByRole('button', { name: '重聽語音提示' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('第 1 列第 1 格，空格'));
    expect(context).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(2);
    view.unmount();
  } finally { vi.unstubAllGlobals(); }
});
