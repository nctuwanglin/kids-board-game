import { expect, test, type Locator, type Page } from 'playwright/test';

const STORAGE_KEY = 'qiqi-forest:v1';

async function openLocalReversi(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /黑白竹谷/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: /8×8 自由對局/ }).click();
  return page.getByRole('grid', { name: '黑白棋棋盤' });
}

async function resumeBoardSnapshot(board: Locator): Promise<readonly string[]> {
  return board.getByRole('gridcell').evaluateAll((cells) => cells.map((cell) => {
    const piece = cell.querySelector('.disc-black') ? 'B'
      : cell.querySelector('.disc-white') ? 'W' : 'empty';
    return [
      cell.getAttribute('aria-label'),
      piece,
      cell.classList.contains('legal-cell') ? 'legal-cell' : 'not-legal',
    ].join('|');
  }));
}

async function positionOnlyBoardSnapshot(board: Locator): Promise<string> {
  return board.getByRole('gridcell').evaluateAll((cells) => cells.map((cell) => (
    cell.querySelector('.disc-black') ? 'B'
      : cell.querySelector('.disc-white') ? 'W' : '.'
  )).join(''));
}

async function unlockParentArea(page: Page): Promise<void> {
  const gate = page.getByRole('button', { name: '進入家長專區' });
  await gate.hover();
  await page.mouse.down();
  await expect(page.getByText(/請繼續按住，還有 [12] 秒/)).toBeVisible({ timeout: 1_500 });
  await expect(page.getByRole('heading', { name: '家長專區' })).toBeVisible({ timeout: 3_500 });
  await page.mouse.up();
}

test('a legal move survives reload and reopening the same board', async ({ page }) => {
  await page.goto('/');
  const board = await openLocalReversi(page);
  await board.getByRole('gridcell', { name: '可以走到這裡' }).first().click();
  await expect(page.getByText('換你囉')).toBeVisible();
  const moved = await resumeBoardSnapshot(board);

  await page.reload();
  const restoredBoard = await openLocalReversi(page);

  expect(await resumeBoardSnapshot(restoredBoard)).toEqual(moved);
});

test('a controlled production app shell reloads offline after an online load', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  try {
    expect(await page.evaluate(() => navigator.onLine), 'browser reports offline before reload').toBe(false);
    await expect(page.getByRole('status')).toContainText('目前沒有網路，已下載的遊戲仍可繼續玩。');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('目前沒有網路，已下載的遊戲仍可繼續玩。');
  } finally {
    await context.setOffline(false);
  }
  await expect(page.getByText('目前沒有網路，已下載的遊戲仍可繼續玩。'))
    .toBeHidden({ timeout: 8_000 });
});

test('throwing browser storage warns parents while the in-memory game remains playable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, 'setItem', {
      configurable: true,
      value: () => { throw new DOMException('blocked for acceptance test', 'QuotaExceededError'); },
    });
  });
  await page.goto('/');
  const board = await openLocalReversi(page);

  await board.getByRole('gridcell', { name: '可以走到這裡' }).first().click();
  await expect(page.getByText('遊戲可以繼續，但目前無法保存。')).toBeVisible();
  const firstFailedSave = await positionOnlyBoardSnapshot(board);
  await expect(page.getByText('換你囉')).toBeHidden({ timeout: 3_000 });
  await board.getByRole('gridcell', { name: '可以走到這裡' }).first().click();
  expect(await positionOnlyBoardSnapshot(board)).not.toBe(firstFailedSave);

  await page.getByRole('button', { name: /回森林地圖/ }).click();
  await page.getByRole('button', { name: '家長專區' }).click();
  await unlockParentArea(page);
  await expect(page.getByRole('alert')).toContainText('瀏覽器儲存目前無法使用');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
});
