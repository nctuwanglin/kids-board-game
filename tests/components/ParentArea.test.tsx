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

const STORAGE_KEY = 'qiqi-forest:v1';
const appCss = readFileSync('src/app/app.css', 'utf8');

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  setCalls = 0;
  removeCalls = 0;
  failSave = false;
  failClear = false;

  getItem(key: string): string | null { return this.values.get(key) ?? null; }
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
}: {
  initial?: AppDataV1;
  storage?: MemoryStorage;
  warning?: 'corrupt-data' | 'unsupported-version' | 'storage-unavailable';
}) {
  const [data, setData] = useState(initial);
  return (
    <ParentArea
      data={data}
      initialWarning={warning}
      storage={storage}
      onBack={() => undefined}
      onChange={setData}
      onReset={setData}
    />
  );
}

function holdGate(milliseconds = 3_000) {
  const gate = screen.getByRole('button', { name: '進入家長專區' });
  fireEvent.pointerDown(gate, { pointerId: 7, button: 0 });
  act(() => { vi.advanceTimersByTime(milliseconds); });
  return gate;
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
    ['pointer up', (button: HTMLElement) => fireEvent.pointerUp(button, { pointerId: 7 })],
    ['pointer cancel', (button: HTMLElement) => fireEvent.pointerCancel(button, { pointerId: 7 })],
    ['pointer leave', (button: HTMLElement) => fireEvent.pointerLeave(button, { pointerId: 7 })],
    ['lost pointer capture', (button: HTMLElement) => fireEvent.lostPointerCapture(button, { pointerId: 7 })],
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

    fireEvent.pointerDown(gate, { pointerId: 9, button: 0 });
    fireEvent.pointerUp(gate, { pointerId: 9 });
    act(() => { vi.advanceTimersByTime(1_499); });
    expect(screen.queryByRole('heading', { name: '家長專區' })).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('heading', { name: '家長專區' })).toBeVisible();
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
    fireEvent.pointerDown(screen.getByRole('button', { name: '進入家長專區' }), {
      pointerId: 2,
      button: 0,
    });
    act(() => { vi.advanceTimersByTime(2_999); });
    view.unmount();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(onUnlock).not.toHaveBeenCalled();
  });
});

describe('parent settings and summaries', () => {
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
    expect(within(progress).getAllByRole('article')).toHaveLength(5);
    expect(within(progress).getByText('西洋棋：完成 2／4 階段')).toBeVisible();
    expect(within(progress).getByText('黑白棋：完成 1／4 階段')).toBeVisible();
    expect(within(progress).getByText('認識小兵、城堡、騎士、主教、皇后和國王')).toBeVisible();
    expect(within(progress).getByText('讓城堡直走、主教斜走，或讓騎士跳一步')).toBeVisible();
    expect(within(progress).getByText('累計使用提示 4 次')).toBeVisible();

    const recent = screen.getByRole('list', { name: '最近完成的棋局' });
    const items = within(recent).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('黑白棋');
    expect(items[0]).toHaveTextContent('平手');
    expect(items[0]).toHaveTextContent('雙人同機');
    expect(items[0]).toHaveTextContent('一起練習');
    expect(items[1]).toHaveTextContent('西洋棋');
    expect(items[1]).toHaveTextContent('獲勝');
    expect(items[1]).toHaveTextContent('自由對局');
    expect(screen.getByText('已取得 2 張故事貼紙')).toBeVisible();
    expect(screen.getByText('熊貓竹葉、耐心橡果')).toBeVisible();
  });

  it('uses clear empty states when there is no learned concept, completed game, or sticker', () => {
    vi.useFakeTimers();
    render(<Harness />);
    holdGate();
    expect(screen.getAllByText('還沒有完成的課程概念。')).toHaveLength(5);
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

  it('returns to a visibly reset production map after the confirmed clear', () => {
    vi.useFakeTimers();
    const storage = new MemoryStorage();
    const data = createDefaultAppData();
    data.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 2 };
    saveAppData(storage, data);
    render(<App storage={storage} />);
    expect(screen.getByLabelText('黑白棋課程進度，完成 1／3')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '家長專區' }));
    holdGate();
    fireEvent.click(screen.getByRole('button', { name: '重設全部資料' }));
    fireEvent.click(screen.getByRole('button', { name: '確認清除且無法復原' }));

    expect(screen.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
    expect(screen.getByLabelText('黑白棋課程進度，完成 0／3')).toBeVisible();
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
