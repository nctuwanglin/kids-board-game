import { StrictMode, useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData, type AppDataV1 } from '../../src/core/storage/schema';
import { loadAppData, saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { ParentArea } from '../../src/features/parents/ParentArea';
import { ParentGate } from '../../src/features/parents/ParentGate';
import type { PwaRegistrar } from '../../src/core/pwa/registration';

const STORAGE_KEY = 'qiqi-forest:v1';
const appCss = readFileSync('src/app/app.css', 'utf8');

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  getCalls = 0;
  setCalls = 0;
  removeCalls = 0;
  failLoad = false;
  failSave = false;
  failClear = false;

  getItem(key: string): string | null {
    this.getCalls += 1;
    if (this.failLoad) throw new Error('blocked');
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.setCalls += 1;
    if (this.failSave) throw new Error('quota');
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.removeCalls += 1;
    if (this.failClear) throw new Error('blocked');
    this.values.delete(key);
  }
}

function Harness({
  initial = createDefaultAppData(),
  storage = new MemoryStorage(),
  warning,
  pwaNotice,
}: {
  initial?: AppDataV1;
  storage?: MemoryStorage;
  warning?: 'corrupt-data' | 'unsupported-version' | 'storage-unavailable';
  pwaNotice?: {
    kind: 'update-ready' | 'offline-ready' | 'error';
    onUpdate?: () => void;
    onDismiss: () => void;
  };
}) {
  const [data, setData] = useState(initial);
  return (
    <ParentArea
      data={data}
      initialWarning={warning}
      pwaNotice={pwaNotice}
      storage={storage}
      onBack={() => undefined}
      onChange={setData}
      onReset={setData}
    />
  );
}

function holdGate(milliseconds = 3_000) {
  const gate = screen.getByRole('button', { name: '進入家長專區' });
  dispatchPointer(gate, 'pointerdown', { pointerId: 7, button: 0 });
  act(() => { vi.advanceTimersByTime(milliseconds); });
  return gate;
}

function dispatchPointer(
  target: Element | Window,
  type: string,
  properties: Record<string, number> = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: properties.button,
    buttons: properties.buttons,
    clientX: properties.clientX,
    clientY: properties.clientY,
  });
  Object.defineProperty(event, 'pointerId', {
    configurable: true,
    value: properties.pointerId ?? 0,
  });
  act(() => { target.dispatchEvent(event); });
}

function mockGateRect(gate: HTMLElement) {
  return vi.spyOn(gate, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    right: 100,
    bottom: 100,
    left: 0,
    width: 100,
    height: 50,
    toJSON: () => ({}),
  } as DOMRect);
}

function cssBlock(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return appCss.match(new RegExp(`(?:^|})\\s*${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ParentGate', () => {
  it('unlocks at exactly 3000ms, never at 2999ms, and moves focus to the parent heading', () => {
    vi.useFakeTimers();
    render(<Harness />);

    holdGate(2_999);
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    expect(screen.getByText(/還有/)).toBeVisible();

    act(() => { vi.advanceTimersByTime(1); });
    const heading = screen.getByRole('heading', { name: '家長專區' });
    expect(heading).toHaveFocus();
  });

  it.each([
    ['pointer up', (button: HTMLElement) => dispatchPointer(button, 'pointerup', { pointerId: 7 })],
    ['pointer cancel', (button: HTMLElement) => dispatchPointer(button, 'pointercancel', { pointerId: 7 })],
    ['pointer leave', (button: HTMLElement) => {
      mockGateRect(button);
      dispatchPointer(button, 'pointerleave', { pointerId: 7, clientX: 101, clientY: 50 });
    }],
    ['lost pointer capture', (button: HTMLElement) => dispatchPointer(button, 'lostpointercapture', { pointerId: 7 })],
    ['window blur', () => fireEvent.blur(window)],
  ])('cancels a short hold on %s', (_label, cancel) => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = holdGate(1_500);

    cancel(gate);
    act(() => { vi.advanceTimersByTime(5_000); });

    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    expect(screen.getByText('請持續按住 3 秒')).toBeVisible();
  });

  it('tracks one pointer and ignores an extra pointer instead of restarting or cancelling the hold', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = holdGate(1_500);

    dispatchPointer(gate, 'pointerdown', { pointerId: 9, button: 0 });
    dispatchPointer(gate, 'pointerup', { pointerId: 9 });
    act(() => { vi.advanceTimersByTime(1_499); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('heading', { name: '家長專區' })).toBeVisible();
  });

  it('cancels the active hold when its pointer really moves outside the button on window', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });
    mockGateRect(gate);

    dispatchPointer(gate, 'pointerdown', { pointerId: 7, button: 0, clientX: 50, clientY: 50 });
    act(() => { vi.advanceTimersByTime(1_500); });
    dispatchPointer(window, 'pointermove', { pointerId: 7, buttons: 1, clientX: 101, clientY: 50 });
    act(() => { vi.advanceTimersByTime(5_000); });

    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    expect(screen.getByText('請持續按住 3 秒')).toBeVisible();
  });

  it('keeps holding for an inside window move and ignores another pointer outside', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });
    mockGateRect(gate);

    dispatchPointer(gate, 'pointerdown', { pointerId: 7, button: 0, clientX: 50, clientY: 50 });
    act(() => { vi.advanceTimersByTime(1_500); });
    expect(screen.getByRole('button', { name: '進入家長專區' })).toBe(gate);
    expect(gate.getBoundingClientRect().right).toBe(100);
    expect(screen.getByText(/還有/)).toBeVisible();
    dispatchPointer(window, 'pointermove', { pointerId: 7, buttons: 1, clientX: 50, clientY: 50 });
    expect(screen.getByText(/還有/)).toBeVisible();
    dispatchPointer(window, 'pointermove', { pointerId: 9, buttons: 1, clientX: 500, clientY: 500 });
    expect(screen.getByText(/還有/)).toBeVisible();
    dispatchPointer(window, 'pointerup', { pointerId: 9, clientX: 500, clientY: 500 });
    expect(screen.getByText(/還有/)).toBeVisible();
    act(() => { vi.advanceTimersByTime(1_500); });

    expect(screen.getByRole('heading', { name: '家長專區' })).toBeVisible();
  });

  it('cancels on a matching pointerup dispatched outside through window', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });
    mockGateRect(gate);

    dispatchPointer(gate, 'pointerdown', { pointerId: 7, button: 0, clientX: 50, clientY: 50 });
    act(() => { vi.advanceTimersByTime(1_000); });
    dispatchPointer(window, 'pointerup', { pointerId: 7, clientX: 500, clientY: 500 });
    act(() => { vi.advanceTimersByTime(5_000); });

    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
  });

  it('does not capture the pointer so browser drag-out events retain their real target', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });
    const setPointerCapture = vi.fn();
    Object.defineProperty(gate, 'setPointerCapture', { configurable: true, value: setPointerCapture });

    dispatchPointer(gate, 'pointerdown', { pointerId: 7, button: 0 });

    expect(setPointerCapture).not.toHaveBeenCalled();
  });

  it('normalizes pointer events without an explicit pointerId and still cancels them', () => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });
    fireEvent.pointerDown(gate);
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByText(/還有/)).toBeVisible();
    fireEvent.pointerUp(gate);
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
  });

  it.each(['Enter', ' '])('requires the same three-second hold for the %s key', (key) => {
    vi.useFakeTimers();
    render(<Harness />);
    const gate = screen.getByRole('button', { name: '進入家長專區' });

    fireEvent.keyDown(gate, { key });
    act(() => { vi.advanceTimersByTime(2_999); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    fireEvent.keyDown(gate, { key, repeat: true });
    act(() => { vi.advanceTimersByTime(1); });

    expect(screen.getByRole('heading', { name: '家長專區' })).toHaveFocus();
  });

  it('cancels a keyboard hold on keyup or blur', () => {
    vi.useFakeTimers();
    const first = render(<Harness />);
    const enterGate = screen.getByRole('button', { name: '進入家長專區' });
    fireEvent.keyDown(enterGate, { key: 'Enter' });
    act(() => { vi.advanceTimersByTime(1_000); });
    fireEvent.keyUp(enterGate, { key: 'Enter' });
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();

    first.unmount();
    render(<Harness />);
    const spaceGate = screen.getByRole('button', { name: '進入家長專區' });
    fireEvent.keyDown(spaceGate, { key: ' ' });
    act(() => { vi.advanceTimersByTime(1_000); });
    fireEvent.blur(spaceGate);
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
  });

  it('does not unlock late after StrictMode unmount cleanup', () => {
    vi.useFakeTimers();
    const onUnlock = vi.fn();
    const view = render(<StrictMode><ParentGate onUnlock={onUnlock} /></StrictMode>);
    dispatchPointer(screen.getByRole('button', { name: '進入家長專區' }), 'pointerdown', {
      pointerId: 2, button: 0,
    });
    act(() => { vi.advanceTimersByTime(2_999); });
    view.unmount();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(onUnlock).not.toHaveBeenCalled();
  });
});

describe('parent settings and summaries', () => {
  it('keeps update controls behind the parent gate and allows a deliberate update or dismissal', () => {
    vi.useFakeTimers();
    const onUpdate = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Harness
        pwaNotice={{ kind: 'update-ready', onUpdate, onDismiss }}
      />,
    );

    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
    expect(screen.queryByText('有新的森林版本')).not.toBeInTheDocument();

    holdGate();
    expect(screen.getByText('有新的森林版本可以使用。')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(onUpdate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '稍後再說' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows a prepared update only after the service worker completion callback', async () => {
    vi.useFakeTimers();
    const update = vi.fn(async () => undefined);
    let registrationCallbacks: Parameters<PwaRegistrar>[0] | undefined;
    const registerPwa: PwaRegistrar = vi.fn((lifecycle) => {
      registrationCallbacks = lifecycle;
      return () => undefined;
    });
    render(<App storage={new MemoryStorage()} registerPwa={registerPwa} />);

    expect(screen.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    act(() => { registrationCallbacks?.onUpdateReady(update); });
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();

    holdGate();
    fireEvent.click(screen.getByRole('button', { name: '立即更新' }));
    expect(update).toHaveBeenCalledTimes(1);

    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('更新已準備好，下次開啟時生效。')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '更新中…' }));
    expect(update).toHaveBeenCalledTimes(1);

    act(() => { registrationCallbacks?.onUpdatePrepared(); });
    expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
  });

  it.each([
    ['offline-ready', '遊戲已準備好，沒有網路時也能繼續玩。'],
    ['error', '離線功能目前無法準備，連上網路時仍可正常遊玩。'],
  ] as const)('shows a friendly parent-only %s registration status', (kind, copy) => {
    vi.useFakeTimers();
    render(<Harness pwaNotice={{ kind, onDismiss: vi.fn() }} />);
    expect(screen.queryByText(copy)).not.toBeInTheDocument();
    holdGate();
    expect(screen.getByText(copy)).toBeVisible();
    expect(screen.queryByText(/Error|TypeError|service worker/i)).not.toBeInTheDocument();
  });

  it('keeps the no-reload update-prepared status behind the parent gate', () => {
    vi.useFakeTimers();
    render(<Harness pwaNotice={{
      kind: 'update-prepared',
      onDismiss: vi.fn(),
    } as never} />);

    expect(screen.queryByText('更新已準備好，下次開啟時生效。')).not.toBeInTheDocument();
    holdGate();
    expect(screen.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
    expect(screen.queryByRole('button', { name: '立即更新' })).not.toBeInTheDocument();
  });

  it('immutably applies and saves every setting exactly once with immediate UI feedback', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    const initial = createDefaultAppData();
    render(<Harness initial={initial} storage={storage} />);
    holdGate();

    fireEvent.change(screen.getByRole('combobox', { name: '森林夥伴難度' }), {
      target: { value: 'expert' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: '語音引導' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '操作音效' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '落子提示' }));
    fireEvent.change(screen.getByRole('combobox', { name: '休息提醒' }), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: '雙人棋盤自動轉向' }));

    expect(storage.setCalls).toBe(6);
    expect(initial.settings).toEqual(createDefaultAppData().settings);
    expect(loadAppData(storage).data.settings).toEqual({
      npcDifficulty: 'expert',
      voice: false,
      sound: false,
      moveHints: false,
      restReminderMinutes: 0,
      rotateTwoPlayerBoard: true,
    });
    expect(screen.getByRole('checkbox', { name: '落子提示' })).not.toBeChecked();
  });

  it('keeps the immediate setting in memory and gives a truthful warning when saving fails', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failSave = true;
    render(<Harness storage={storage} />);
    holdGate();

    fireEvent.click(screen.getByRole('checkbox', { name: '語音引導' }));

    expect(screen.getByRole('checkbox', { name: '語音引導' })).not.toBeChecked();
    expect(storage.setCalls).toBe(1);
    expect(screen.getByRole('alert')).toHaveTextContent('遊戲可繼續，但目前無法保存');
    expect(screen.queryByText(/已保存/)).not.toBeInTheDocument();
  });

  it.each([
    ['corrupt-data', '部分保存資料損壞'],
    ['unsupported-version', '資料來自較新的版本'],
    ['storage-unavailable', '遊戲可繼續，但目前無法保存'],
  ] as const)('explains %s without exposing raw saved data', (warning, copy) => {
    vi.useFakeTimers();
    render(<Harness warning={warning} />);
    holdGate();
    expect(screen.getByRole('alert')).toHaveTextContent(copy);
    expect(screen.getByRole('alert')).not.toHaveTextContent(STORAGE_KEY);
  });

  it('shows five truthful game summaries, catalog lesson concepts, recent games, and known stickers', () => {
    vi.useFakeTimers();
    const data = createDefaultAppData();
    data.progress.chess = {
      completedLessons: ['chess-pieces', 'chess-moves'], hintCount: 4,
    };
    data.progress.reversi = {
      completedLessons: ['reversi-pieces', 'unknown', 'reversi-mini-6'], hintCount: 2,
    };
    data.gameSummaries = [
      {
        id: 'older', gameId: 'chess', mode: 'single', activity: { type: 'free' },
        result: 'win', hints: 1, difficulty: 'thinking', completedAt: 100,
      },
      {
        id: 'newer', gameId: 'reversi', mode: 'local-two-player',
        activity: { type: 'lesson', lessonId: 'reversi-pieces' },
        result: 'draw', hints: 3, difficulty: 'practice', completedAt: 200,
      },
    ];
    data.rewards.unlocked = ['panda-leaf', 'patient-acorn'];
    render(<Harness initial={data} />);
    holdGate();

    const progress = screen.getByRole('region', { name: '各棋種學習進度' });
    expect(within(progress).getAllByRole('article')).toHaveLength(7);
    expect(within(progress).getByText('西洋棋：完成 2／4 階段')).toBeVisible();
    expect(within(progress).getByText('黑白棋：完成 1／4 階段')).toBeVisible();
    expect(within(progress).getByText('認識小兵、城堡、騎士、主教、皇后和國王')).toBeVisible();
    expect(within(progress).getByText('讓城堡直走、主教斜走，或讓騎士跳一步')).toBeVisible();
    expect(within(progress).getByText('累計使用提示 4 次')).toBeVisible();

    const recent = screen.getByRole('list', { name: '最近完成的棋局' });
    const items = within(recent).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('黑白棋');
    expect(items[0]).toHaveTextContent('和局');
    expect(items[0]).toHaveTextContent('雙人同機');
    expect(items[0]).not.toHaveTextContent('一起練習');
    expect(items[1]).toHaveTextContent('西洋棋');
    expect(items[1]).toHaveTextContent('獲勝');
    expect(items[1]).toHaveTextContent('自由對局');
    expect(screen.getByText('已取得 2 張故事貼紙')).toBeVisible();
    expect(screen.getByText('熊貓竹葉、耐心橡果')).toBeVisible();
  });

  it('labels local results by first and second player without NPC difficulty while keeping child-view single summaries', () => {
    vi.useFakeTimers();
    const data = createDefaultAppData();
    data.gameSummaries = [
      {
        id: 'single', gameId: 'reversi', mode: 'single', activity: { type: 'free' },
        result: 'win', hints: 0, difficulty: 'expert', completedAt: 100,
      },
      {
        id: 'single-draw', gameId: 'checkers', mode: 'single', activity: { type: 'free' },
        result: 'draw', hints: 0, difficulty: 'thinking', completedAt: 150,
      },
      {
        id: 'local-draw', gameId: 'jungle', mode: 'local-two-player', activity: { type: 'free' },
        result: 'draw', hints: 0, difficulty: 'thinking', completedAt: 200,
      },
      {
        id: 'local-second', gameId: 'xiangqi', mode: 'local-two-player', activity: { type: 'free' },
        result: 'loss', hints: 0, difficulty: 'expert', completedAt: 300,
      },
      {
        id: 'local-first', gameId: 'chess', mode: 'local-two-player', activity: { type: 'free' },
        result: 'win', hints: 0, difficulty: 'practice', completedAt: 400,
      },
    ];
    render(<Harness initial={data} />);
    holdGate();

    const items = within(screen.getByRole('list', { name: '最近完成的棋局' }))
      .getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('西洋棋・先手獲勝');
    expect(items[1]).toHaveTextContent('象棋・後手獲勝');
    expect(items[2]).toHaveTextContent('鬥獸棋・和局');
    for (const item of items.slice(0, 3)) {
      expect(item).toHaveTextContent('雙人同機');
      expect(item).toHaveTextContent('自由對局');
      expect(item).not.toHaveTextContent(/一起練習|動動腦|小小高手/);
    }
    expect(items[3]).toHaveTextContent('跳棋・平手');
    expect(items[3]).toHaveTextContent('單人');
    expect(items[3]).toHaveTextContent('動動腦');
    expect(items[4]).toHaveTextContent('黑白棋・獲勝');
    expect(items[4]).toHaveTextContent('單人');
    expect(items[4]).toHaveTextContent('小小高手');
  });

  it('clears a temporary save warning after a successful save and preserves load-recovery warnings', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failSave = true;
    const app = render(<App storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('checkbox', { name: '語音引導' }));
    expect(screen.getByRole('alert')).toHaveTextContent('目前無法保存');

    storage.failSave = false;
    fireEvent.click(screen.getByRole('checkbox', { name: '操作音效' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    app.unmount();
    render(<Harness warning="corrupt-data" />);
    holdGate();
    fireEvent.click(screen.getByRole('checkbox', { name: '語音引導' }));
    expect(screen.getByRole('alert')).toHaveTextContent('部分保存資料損壞');
  });

  it('uses clear empty states when there is no learned concept, completed game, or sticker', () => {
    vi.useFakeTimers();
    render(<Harness />);
    holdGate();
    expect(screen.getAllByText('還沒有完成的課程概念。')).toHaveLength(7);
    expect(screen.getByText('還沒有完成的棋局。')).toBeVisible();
    expect(screen.getByText('還沒有取得故事貼紙。')).toBeVisible();
  });
});

describe('safe reset and production route', () => {
  it('opens an explanation first and only the exact second action clears once', async () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    const data = createDefaultAppData();
    data.progress.chess = { completedLessons: ['chess-pieces'], hintCount: 2 };
    saveAppData(storage, data);
    storage.setCalls = 0;
    render(<Harness initial={data} storage={storage} />);
    holdGate();

    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    expect(storage.removeCalls).toBe(0);
    const dialog = screen.getByRole('dialog', { name: '重設全部資料' });
    expect(dialog).toHaveTextContent('課程進度');
    expect(dialog).toHaveTextContent('棋局');
    expect(dialog).toHaveTextContent('貼紙');
    expect(dialog).toHaveTextContent('設定');
    expect(dialog).toHaveTextContent('無法復原');

    fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(storage.removeCalls).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: '重設全部資料' }), { key: 'Escape' });
    expect(storage.removeCalls).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    fireEvent.click(screen.getByRole('button', { name: '確認清除且無法復原' }));
    expect(storage.removeCalls).toBe(1);
    expect(screen.getByText('還沒有完成的棋局。')).toBeVisible();
    expect(loadAppData(storage).data).toEqual(createDefaultAppData());
  });

  it('retains the original data and warns when clear fails', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    const data = createDefaultAppData();
    data.progress.chess = { completedLessons: ['chess-pieces'], hintCount: 2 };
    saveAppData(storage, data);
    storage.failClear = true;
    render(<Harness initial={data} storage={storage} />);
    holdGate();
    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    fireEvent.click(screen.getByRole('button', { name: '確認清除且無法復原' }));

    expect(storage.removeCalls).toBe(1);
    expect(screen.queryByRole('dialog', { name: '重設全部資料' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('原有資料仍保留');
    expect(screen.getByText('西洋棋：完成 1／4 階段')).toBeVisible();
  });

  it('adds a 48px map entry and relocks every time the parent route is mounted', async () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    render(<App storage={storage} />);
    const entry = screen.getByRole('button', { name: '家長專區' });
    expect(entry).toHaveAttribute('data-target-size', '48px');
    fireEvent.click(entry);
    holdGate();
    expect(screen.getByRole('heading', { name: '家長專區' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    expect(screen.getByRole('button', { name: '進入家長專區' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
  });

  it('lets a mistaken map entry return safely without unlocking', () => {
    render(<App storage={new MemoryStorage()} />);
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    expect(screen.getByRole('button', { name: '進入家長專區' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));
    expect(screen.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
  });

  it('keeps a parent save failure visible after leaving and re-entering the relocked route', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failSave = true;
    render(<App storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('checkbox', { name: '操作音效' }));
    expect(screen.getByRole('alert')).toHaveTextContent('目前無法保存');

    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    expect(screen.getByRole('alert')).toHaveTextContent('目前無法保存');
  });

  it('surfaces a game save failure in the parent area after returning to the map', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failSave = true;
    render(<App storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
    fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
    fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
    fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
    fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));

    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    expect(screen.getByRole('alert')).toHaveTextContent('目前無法保存');
  });

  it('uses an immediate memory-only setting in GameScreen without stale storage overwrite', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failSave = true;
    render(<App storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('checkbox', { name: '落子提示' }));
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));
    fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
    fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
    fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));

    expect(screen.queryByRole('button', { name: '小兔子提示' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    expect(screen.getByRole('checkbox', { name: '落子提示' })).not.toBeChecked();
  });

  it('keeps game changes in the App memory source when browser persistence is unavailable', () => {
    const storage = new MemoryStorage();
    storage.failSave = true;
    render(<App storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
    fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
    fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
    fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
    fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));
    fireEvent.click(screen.getByRole('button', { name: /我的樹屋/ }));

    expect(screen.getByRole('button', { name: '小兔子第一步，第一次在自由對局自己走棋' }))
      .toBeVisible();
  });

  it('keeps settings, play progress, rewards, restored play, and warnings in one App memory source when all storage access throws', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    storage.failLoad = true;
    storage.failSave = true;
    render(<App storage={storage} />);

    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('checkbox', { name: '落子提示' }));
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));

    fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
    fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
    fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
    expect(screen.queryByRole('button', { name: '小兔子提示' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByLabelText('可以走到這裡')[0]);
    expect(screen.queryAllByLabelText(/黑棋$|白棋$/)).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: /回森林地圖/ }));

    fireEvent.click(screen.getByRole('button', { name: /我的樹屋/ }));
    expect(screen.getByRole('button', { name: '小兔子第一步，第一次在自由對局自己走棋' }))
      .toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));

    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    expect(screen.getByRole('checkbox', { name: '落子提示' })).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('目前無法保存');
    fireEvent.click(screen.getByRole('button', { name: '回森林地圖' }));

    fireEvent.click(screen.getByRole('button', { name: /黑白竹谷/ }));
    fireEvent.click(screen.getByRole('button', { name: '兩個人輪流玩' }));
    fireEvent.click(screen.getByRole('button', { name: /8×8 自由對局/ }));
    expect(screen.queryAllByLabelText(/黑棋$|白棋$/)).toHaveLength(5);
    expect(screen.queryByRole('button', { name: '小兔子提示' })).not.toBeInTheDocument();
    expect(storage.getCalls).toBe(1);
  });

  it('returns to a visibly reset production map after the confirmed clear', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    const data = createDefaultAppData();
    data.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 2 };
    saveAppData(storage, data);
    render(<App storage={storage} />);
    expect(screen.getByLabelText('黑白棋課程進度，完成 1／4')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    fireEvent.click(screen.getByRole('button', { name: '確認清除且無法復原' }));

    expect(screen.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
    expect(screen.getByLabelText('黑白棋課程進度，完成 0／4')).toBeVisible();
    expect(storage.removeCalls).toBe(1);
  });

  it('backs every adult control and parent overflow boundary with selector-specific CSS', () => {
    for (const selector of [
      '.parent-entry',
      '.parent-gate-button',
      '.parent-gate-back',
      '.parent-back-button',
      '.parent-setting select',
      '.parent-setting input',
      '.parent-reset-button',
      '.parent-reset-dialog button',
    ]) {
      const declarations = cssBlock(selector);
      expect(declarations, `${selector} must have its own CSS rule`).not.toBe('');
      expect(declarations).toMatch(/min-(?:width|height):\s*(?:48px|var\(--touch-min\))/);
    }
    expect(cssBlock('.parent-screen')).toMatch(/overflow-x:\s*hidden/);
    expect(cssBlock('.parent-dashboard')).toMatch(/min-width:\s*0/);
  });
});
