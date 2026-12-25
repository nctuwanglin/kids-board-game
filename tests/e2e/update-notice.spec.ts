import { expect, test, type Page } from 'playwright/test';
// @ts-expect-error The isolated Node test server is an ESM fixture without declarations.
import { startUpdateServer } from './fixtures/update-server.mjs';

async function unlock(page: Page) {
  const gate = page.getByRole('button', { name: '進入家長專區' });
  await gate.hover();
  await page.mouse.down();
  await expect(page.getByRole('heading', { name: '家長專區' })).toBeVisible({ timeout: 5_000 });
  await page.mouse.up();
}

async function install(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

async function checkForRelease(page: Page) {
  // Only this disposable test context: ask the real browser SW registration to update.
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
}

test('a new release never interrupts play, then installs itself on the map with progress and stickers kept', async ({ page }) => {
  const server = await startUpdateServer();
  try {
    await install(page, server.url);
    await page.getByRole('button', { name: /黑白竹谷/ }).click();
    await page.getByRole('button', { name: '兩個人輪流玩' }).click();
    await page.getByRole('button', { name: /黑白棋子認識站/ }).click();
    await page.getByRole('button', { name: '拿起白棋找位置' }).click();
    await page.getByRole('gridcell', { name: '可以走到這裡' }).first().click();
    await expect(page.getByText(/新貼紙來了：熊貓竹葉/)).toBeVisible();
    await page.getByRole('button', { name: '關閉貼紙提示' }).click();
    await expect(page.getByText('換你囉')).toBeHidden({ timeout: 3_000 });
    server.release();
    await checkForRelease(page);
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting);
    await expect(page.getByRole('status', { name: '森林版本提醒' })).toHaveCount(0);
    await expect(page.getByRole('grid', { name: '黑白棋棋盤' })).toBeVisible();
    await page.evaluate(() => { document.title = 'before the new release'; });
    await page.getByRole('button', { name: /回森林地圖/ }).click();
    await expect(page).toHaveTitle('琪琪森林棋盤');
    expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(false);
    await expect(page.getByRole('status', { name: '森林版本提醒' })).toHaveCount(0);
    await expect(page.getByRole('img', { name: '黑白棋課程進度，完成 1／4' })).toBeVisible();
    await page.getByRole('button', { name: /我的樹屋/ }).click();
    await expect(page.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' })).toBeVisible();
  } finally { await server.close(); }
});

test('real worker activation timeout offers retry and succeeds on the second attempt', async ({ page }) => {
  test.setTimeout(60_000);
  const server = await startUpdateServer({ dropFirstActivation: true });
  try {
    await install(page, server.url);
    server.release();
    await page.getByRole('button', { name: '家長專區' }).click();
    await unlock(page);
    await checkForRelease(page);
    await page.getByRole('button', { name: '立即更新' }).click();
    await expect(page.getByRole('button', { name: '更新中…' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重新嘗試' })).toBeVisible({ timeout: 35_000 });
    await expect(page.getByText(/等候更新超過 30 秒/)).toBeVisible();
    await page.getByRole('button', { name: '重新嘗試' }).click();
    await expect(page.getByText('更新已準備好，下次開啟時生效。')).toBeVisible();
    await expect(page.getByRole('heading', { name: '家長專區' })).toBeVisible();
  } finally { await server.close(); }
});

test('a page from a release that waited for a parent is replaced without any tap', async ({ page }) => {
  const server = await startUpdateServer();
  try {
    // Releases up to December 2026 never answered the new worker.
    await page.addInitScript(() => {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'QIQI_RELEASE_PROBE') event.stopImmediatePropagation();
      });
    });
    await install(page, server.url);
    await page.getByRole('button', { name: /我的樹屋/ }).click();
    await page.evaluate(() => { document.title = 'stuck release'; });
    server.release();
    await checkForRelease(page);
    await expect(page).toHaveTitle('琪琪森林棋盤', { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: '琪琪森林' })).toBeVisible();
  } finally { await server.close(); }
});
