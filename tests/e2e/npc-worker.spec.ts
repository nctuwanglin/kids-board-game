import { expect, test, type Page } from 'playwright/test';

const games = [
  {name: '象棋', kingdom: /將軍竹林/, activity: /9×10 自由對局/, own: /紅方/, turn: '紅方輪到你'},
  {name: '西洋棋', kingdom: /城堡山谷/, activity: /8×8 自由對局/, own: /白方/, turn: '白方輪到你'},
  {name: '跳棋', kingdom: /彩虹池塘/, activity: /121 洞自由對局/, own: /紅方/, turn: '紅方輪到你'},
  {name: '鬥獸棋', kingdom: /勇者草原/, activity: /7×9 自由對局/, own: /綠方/, turn: '綠方輪到你'},
  {name: '黑白棋', kingdom: /黑白竹谷/, activity: /8×8 自由對局/, turn: '黑棋輪到你'},
  {name: '葡萄棋', kingdom: /葡萄小園/, activity: /15 顆葡萄自由對局/, turn: '一號小棋手輪到你'},
  {name: '三子棋', kingdom: /三子花園/, activity: /三子棋自由對局/, turn: '紅圈輪到你'},
];
async function open(page: Page, game = games[4]) {
  await page.getByRole('button', {name: game.kingdom}).click();
  await page.getByRole('button', {name: '單人對森林夥伴'}).click();
  await page.getByRole('button', {name: /動動腦/}).click();
  await page.getByRole('button', {name: game.activity}).click();
}
async function childMove(page: Page, game = games[4]) {
  if (game.name === '葡萄棋') {
    await page.getByRole('group', {name: '葡萄棋棋盤'}).getByRole('button', {name: /葡萄$/}).first().click();
    await page.getByRole('button', {name: /摘下葡萄/}).click();
    return;
  }
  if (game.own) {
    const pieces = page.getByRole('gridcell', {name: game.own});
    const count = await pieces.count();
    for (let i = 0; i < count; i++) {
      await pieces.nth(i).click();
      if (await page.locator('.legal-cell').count()) break;
    }
  }
  await page.locator('.legal-cell').first().click();
}

for (const game of games) {
  test(`${game.name} executes a real background reply and returns ownership to the child`, async ({page}) => {
    await page.setViewportSize({width: 1024, height: 900});
    await page.goto('/');
    await open(page, game);
    const workerCreated = page.waitForEvent('worker');
    await childMove(page, game);
    const worker = await workerCreated;
    expect(worker.url()).toMatch(/\/assets\/worker-.*\.js$/);
    await expect(page.locator('.current-player')).toHaveText(game.turn, {timeout: 7_000});
    await expect(page.getByRole('button', {name: '悔棋'})).toBeEnabled();
    await expect(page.getByRole('button', {name: '再試一次'})).toHaveCount(0);
  });
}

test.describe('isolated worker faults', () => {
// Fault routes must not race the production SW's eager asset precache.
test.use({serviceWorkers: 'block'});
for (const width of [390, 768]) {
  test(`${width}px remains responsive during a busy worker and cancels exit/restart`, async ({page, context}) => {
    await page.setViewportSize({width, height: 1024});
    await context.route('**/assets/worker-*.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `self.onmessage = () => { console.log('npc-fixture-busy'); const end = Date.now() + 12000; while (Date.now() < end) {} };`,
    }));
    await page.goto('/');
    await open(page);
    let busy = context.waitForEvent('console', message => message.text() === 'npc-fixture-busy');
    await childMove(page);
    await busy;
    await page.getByRole('button', {name: /回森林地圖/}).click({timeout: 1_500});
    await expect(page.getByRole('heading', {name: '琪琪森林'})).toBeVisible({timeout: 1_500});
    // Reopening resumes the saved NPC turn, creating a new independent worker.
    busy = context.waitForEvent('console', message => message.text() === 'npc-fixture-busy');
    await open(page);
    await busy;
    await page.getByRole('button', {name: '暫停'}).click({timeout: 1_500});
    await page.getByRole('button', {name: '重新開始'}).click();
    await expect(page.locator('.current-player')).toHaveText('黑棋輪到你');
    await expect(page.locator('.disc-black')).toHaveCount(2);
    await expect(page.locator('.disc-white')).toHaveCount(2);
    const sizes = await page.evaluate(() => ({width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth}));
    expect(sizes.scroll).toBeLessThanOrEqual(sizes.width);
  });
}

for (const fault of ['timeout', 'load-error']) {
  test(`${fault} offers retry and a fresh worker completes the same turn`, async ({page, context}) => {
    let requests = 0;
    await context.route('**/assets/worker-*.js', async route => {
      requests += 1;
      if (requests > 1) { await route.continue(); return; }
      if (fault === 'load-error') { await route.abort(); return; }
      await route.fulfill({contentType: 'application/javascript', body: 'self.onmessage = () => {};'});
    });
    await page.goto('/');
    await open(page);
    await childMove(page);
    const retry = page.getByRole('button', {name: '再試一次'});
    await expect(retry).toBeVisible({timeout: 7_000});
    await expect(page.locator('.disc-black')).toHaveCount(4);
    await expect(page.getByRole('gridcell').first()).toBeDisabled();
    await retry.click();
    await expect(page.locator('.current-player')).toHaveText('黑棋輪到你', {timeout: 7_000});
    expect(requests).toBe(2);
  });
}
});

test('production worker is cached and can reply after an offline reload', async ({page, context}) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  try {
    await page.reload();
    await open(page);
    const workerCreated = page.waitForEvent('worker');
    await childMove(page);
    await workerCreated;
    await expect(page.locator('.current-player')).toHaveText('黑棋輪到你', {timeout: 7_000});
    await expect(page.getByText('目前沒有網路，已下載的遊戲仍可繼續玩。')).toBeVisible();
  } finally { await context.setOffline(false); }
});
