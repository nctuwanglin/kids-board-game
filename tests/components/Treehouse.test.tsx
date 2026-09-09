import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { App } from '../../src/app/App';
import { createDefaultAppData, type AppDataV1 } from '../../src/core/storage/schema';
import { loadAppData, saveAppData, type StorageAdapter } from '../../src/core/storage/store';
import { REWARD_CATALOG } from '../../src/features/rewards/rewards';
import { Treehouse } from '../../src/features/rewards/Treehouse';

const appCss = readFileSync('src/app/app.css', 'utf8');

class MemoryStorage implements StorageAdapter {
  private values = new Map<string, string>();
  setCalls = 0;

  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void {
    this.setCalls += 1;
    this.values.set(key, value);
  }
  removeItem(key: string): void { this.values.delete(key); }
}

function Harness({ initial }: { initial: AppDataV1 }) {
  const [data, setData] = useState(initial);
  return <Treehouse data={data} onBack={() => undefined} onChange={setData} />;
}

function unlockedData(...ids: string[]): AppDataV1 {
  const data = createDefaultAppData();
  data.rewards.unlocked = ids;
  return data;
}

function setZoneRect(zone: HTMLElement) {
  vi.spyOn(zone, 'getBoundingClientRect').mockReturnValue({
    left: 25,
    top: 25,
    right: 425,
    bottom: 225,
    width: 400,
    height: 200,
    x: 25,
    y: 25,
    toJSON: () => ({}),
  });
}

function cssBlock(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return appCss.match(new RegExp(`(?:^|})\\s*${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
}

function expectDirect48pxContract(selector: string) {
  const declarations = cssBlock(selector);
  expect(declarations, `${selector} must have its own CSS rule`).not.toBe('');
  expect(declarations).toMatch(/min-width:\s*(?:48px|var\(--touch-min\))/);
  expect(declarations).toMatch(/min-height:\s*(?:48px|var\(--touch-min\)|max\(var\(--touch-min\),)/);
}

it('shows the rabbit treehouse and a calm empty collection without clickable locked stickers', () => {
  render(<Harness initial={createDefaultAppData()} />);

  expect(screen.getByRole('heading', { name: '我的樹屋' })).toBeVisible();
  expect(screen.getByRole('img', { name: '樹屋小兔子' })).toBeVisible();
  expect(screen.getByText('完成課程或棋局後，故事貼紙會來到這裡。')).toBeVisible();
  expect(screen.getAllByLabelText(/尚未收集$/)).toHaveLength(REWARD_CATALOG.length);
  expect(screen.queryByRole('button', { name: /熊貓竹葉/ })).not.toBeInTheDocument();
});

it('offers every unlocked sticker as a 48px accessible button with its source', () => {
  render(<Harness initial={unlockedData('panda-leaf', 'patient-acorn')} />);

  const leaf = screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' });
  const acorn = screen.getByRole('button', { name: '耐心橡果，第一次耐心完成棋局' });
  expect(leaf).toHaveAttribute('data-target-size', '48px');
  expect(acorn).toHaveAttribute('data-target-size', '48px');
  expect(screen.getByText('已收集 2／37 張')).toBeVisible();
});

it('places the selected sticker from pointer coordinates normalized to the treehouse zone', async () => {
  const user = userEvent.setup();
  render(<Harness initial={unlockedData('panda-leaf')} />);
  const zone = screen.getByRole('button', { name: '樹屋布置區' });
  setZoneRect(zone);

  await user.click(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' }));
  fireEvent.click(zone, { clientX: 125, clientY: 175 });

  const placed = screen.getByRole('img', { name: '樹屋裡的熊貓竹葉' });
  expect(placed).toHaveStyle({ '--sticker-x': '0.25', '--sticker-y': '0.75' });
  expect(screen.getByText('熊貓竹葉放進樹屋了。')).toBeVisible();
});

it('keyboard activation places at the normalized center just like pointer activation', async () => {
  const user = userEvent.setup();
  render(<Harness initial={unlockedData('panda-leaf')} />);

  await user.click(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' }));
  fireEvent.keyDown(screen.getByRole('button', { name: '樹屋布置區' }), { key: 'Enter' });

  expect(screen.getByRole('img', { name: '樹屋裡的熊貓竹葉' })).toHaveStyle({
    '--sticker-x': '0.5',
    '--sticker-y': '0.5',
  });
});

it('returns a selected placed sticker to the collection without losing its button', async () => {
  const data = unlockedData('panda-leaf');
  data.rewards.placements = { 'panda-leaf': { x: 0.2, y: 0.3 } };
  const user = userEvent.setup();
  render(<Harness initial={data} />);

  await user.click(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' }));
  await user.click(screen.getByRole('button', { name: '收回收藏冊' }));

  expect(screen.queryByRole('img', { name: '樹屋裡的熊貓竹葉' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' })).toBeEnabled();
});

it('persists a responsive normalized placement through the production route and reload', async () => {
  const storage = new MemoryStorage();
  saveAppData(storage, unlockedData('panda-leaf'));
  const user = userEvent.setup();
  const first = render(<App storage={storage} />);

  await user.click(screen.getByRole('button', { name: /我的樹屋/ }));
  await user.click(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' }));
  fireEvent.keyDown(screen.getByRole('button', { name: '樹屋布置區' }), { key: ' ' });
  expect(loadAppData(storage).data.rewards.placements['panda-leaf']).toEqual({ x: 0.5, y: 0.5 });

  await user.click(screen.getByRole('button', { name: '回森林地圖' }));
  expect(screen.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
  first.unmount();

  render(<App storage={storage} />);
  await user.click(screen.getByRole('button', { name: /我的樹屋/ }));
  expect(screen.getByRole('img', { name: '樹屋裡的熊貓竹葉' })).toHaveStyle({
    '--sticker-x': '0.5',
    '--sticker-y': '0.5',
  });
});

it('silently reconciles legacy progress and summaries once before opening the production Treehouse', async () => {
  const storage = new MemoryStorage();
  const legacy = createDefaultAppData();
  legacy.progress.reversi = { completedLessons: ['reversi-pieces'], hintCount: 0 };
  legacy.gameSummaries = [{
    id: 'legacy-finished-game',
    gameId: 'reversi',
    mode: 'local-two-player',
    activity: { type: 'free' },
    result: 'draw',
    hints: 0,
    difficulty: 'thinking',
    completedAt: 10,
  }];
  legacy.savedGames = {};
  saveAppData(storage, legacy);
  const user = userEvent.setup();
  const first = render(<App storage={storage} />);

  await waitFor(() => expect(storage.setCalls).toBe(2));
  await user.click(screen.getByRole('button', { name: /我的樹屋/ }));
  expect(screen.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' })).toBeVisible();
  expect(screen.getByRole('button', { name: '耐心橡果，第一次耐心完成棋局' })).toBeVisible();
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();
  expect(loadAppData(storage).data.rewards.unlocked).toEqual(['panda-leaf', 'patient-acorn']);

  first.unmount();
  render(<App storage={storage} />);
  await user.click(screen.getByRole('button', { name: /我的樹屋/ }));
  expect(storage.setCalls).toBe(2);
  expect(screen.getByText('已收集 2／37 張')).toBeVisible();
  expect(screen.queryByRole('button', { name: '關閉貼紙提示' })).not.toBeInTheDocument();
});

it('exposes the treehouse geometry, target-size and overflow CSS contract', () => {
  render(<Harness initial={unlockedData('panda-leaf')} />);

  const zone = screen.getByRole('button', { name: '樹屋布置區' });
  expect(zone).toHaveAttribute('data-coordinate-space', 'normalized-0-1');
  expect(zone).toHaveAttribute('data-keyboard-placement', 'center');
  expect(appCss).toMatch(/\.treehouse-screen[\s\S]*?overflow-x: hidden/);
  expect(appCss).toMatch(/\.treehouse-zone[\s\S]*?overflow: hidden/);
  expect(appCss).toMatch(/\.placed-sticker[\s\S]*?var\(--sticker-x\)[\s\S]*?var\(--sticker-y\)/);
});

it('backs every Treehouse interactive target with selector-specific 48px CSS', () => {
  for (const selector of [
    '.treehouse-entry',
    '.treehouse-zone',
    '.sticker-button',
    '.collect-button',
    '.reward-feedback button',
  ]) {
    expectDirect48pxContract(selector);
  }
});

it('uses a fluid mobile sticker grid and keeps every Treehouse layer inside the viewport', () => {
  expect(cssBlock('.treehouse-screen')).toMatch(/overflow-x:\s*hidden/);
  expect(cssBlock('.sticker-collection')).toMatch(/min-width:\s*0/);
  expect(cssBlock('.sticker-grid')).toMatch(
    /grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(min\(56px,\s*100%\),\s*1fr\)\)/,
  );
  expect(cssBlock('.treehouse-zone')).toMatch(/overflow:\s*hidden/);
});
