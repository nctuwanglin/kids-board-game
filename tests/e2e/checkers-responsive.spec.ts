import { expect, test, type Locator, type Page } from 'playwright/test';

const STORAGE_KEY = 'qiqi-forest:v1';

async function openFullLocalCheckers(page: Page, inspectPicker = false): Promise<void> {
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      version: 1,
      child: { nickname: '', avatar: 'rabbit' },
      settings: {
        npcDifficulty: 'auto', voice: true, sound: true, moveHints: true,
        restReminderMinutes: 15, rotateTwoPlayerBoard: false,
      },
      progress: {
        checkers: {
          completedLessons: ['checkers-pieces', 'checkers-step', 'checkers-mini'],
          hintCount: 0,
        },
      },
      savedGames: {},
      rewards: { unlocked: [], placements: {} },
    }));
  }, { key: STORAGE_KEY });
  await page.goto('/');
  if (inspectPicker) {
    await expect(page.locator('.progress-dot')).toHaveCount(28);
    await expectTargetsAtLeast48(page.locator('.kingdom-card'));
    await expectNoHorizontalOverflow(page);
  }
  await page.getByRole('button', { name: /彩虹池塘/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  if (inspectPicker) {
    await expectTargetsAtLeast48(page.locator('.activity-card'));
    await expect(page.getByRole('button', { name: /121 洞完整對局/ })).toBeEnabled();
    await expectNoHorizontalOverflow(page);
  }
  await page.getByRole('button', { name: /121 洞完整對局/ }).click();
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
}

async function expectTargetsAtLeast48(targets: Locator): Promise<void> {
  const count = await targets.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const box = await targets.nth(index).boundingBox();
    expect(box, `target ${index + 1} should have a bounding box`).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(48);
  }
}

async function expectNoPositiveAreaOverlap(targets: Locator, targetName: string): Promise<void> {
  const rectangles = await targets.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  }));
  for (let first = 0; first < rectangles.length; first += 1) {
    for (let second = first + 1; second < rectangles.length; second += 1) {
      const horizontalOverlap = Math.min(rectangles[first].right, rectangles[second].right)
        - Math.max(rectangles[first].left, rectangles[second].left);
      const verticalOverlap = Math.min(rectangles[first].bottom, rectangles[second].bottom)
        - Math.max(rectangles[first].top, rectangles[second].top);
      expect(
        horizontalOverlap > 0 && verticalOverlap > 0,
        `${targetName} ${first + 1} and ${second + 1} overlap`,
      ).toBe(false);
    }
  }
}

test('623px phone portrait plays on the board, also when a tap lands beside a marble', async ({ page }) => {
  await page.setViewportSize({ width: 623, height: 900 });
  await openFullLocalCheckers(page, true);

  await expect(page.getByRole('grid', { name: '跳棋星形棋盤' })).toHaveCount(0);
  const overview = page.getByRole('group', { name: '跳棋星形棋盤總覽' });
  await expect(overview).toBeVisible();
  await expect(overview.locator('button')).toHaveCount(121);

  await expectNoPositiveAreaOverlap(overview.locator('button'), 'compact holes');
  const marble = (await overview.locator('button:has(.checkers-marble-first)').first().boundingBox())!;
  // Just below the marble, in the gap between two holes.
  await page.mouse.click(marble.x + marble.width / 2, marble.y + marble.height + 2);
  await expect(overview.locator('.is-selected')).toHaveCount(1);
  await overview.locator('.is-legal').first().click();
  await expect(page.getByText('換你囉')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

for (const viewport of [
  { width: 624, height: 900 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} fits 121 holes and offers enlarged 48px targets`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openFullLocalCheckers(page);

    const board = page.getByRole('grid', { name: '跳棋星形棋盤' });
    await expect(board).toBeVisible();
    const holes = board.getByRole('gridcell');
    await expect(holes).toHaveCount(121);
    await expectNoPositiveAreaOverlap(holes, 'fitted holes');
    await expect(page.locator('.game-tools')).toBeInViewport({ ratio: 1 });
    await expect(board).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: '放大棋洞' }).click();
    await expectTargetsAtLeast48(holes);

    await expectNoPositiveAreaOverlap(holes, 'direct holes');
    await expectNoHorizontalOverflow(page);
  });
}

for (const viewport of [{ width: 768, height: 1024 }, { width: 1024, height: 768 }]) {
  test(`grapes and tools fit at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: /葡萄小園/ }).click();
    await page.getByRole('button', { name: /馬上開始玩/ }).click();
    await expect(page.locator('.grape-point')).toHaveCount(15);
    await expect(page.locator('.grape-play')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.game-tools')).toBeInViewport({ ratio: 1 });
  });
}

for (const kingdom of ['將軍竹林', '彩虹池塘']) {
  test(`${kingdom} opens at the top in phone portrait`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: new RegExp(kingdom) }).click();
    await page.getByRole('button', { name: /馬上開始玩/ }).click();
    for (const selector of ['.game-header', '.game-header button', '.coach-panel', '.board-panel [role="group"]']) {
      const element = page.locator(selector);
      await expect(element).toBeVisible();
      expect((await element.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    }
    const buttons = page.locator('.game-tools button');
    await expect(buttons).toHaveCount(3);
    let end = -14;
    for (const button of await buttons.all()) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(box.x - end).toBeGreaterThanOrEqual(14);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      end = box.x + box.width;
    }
  });
}
