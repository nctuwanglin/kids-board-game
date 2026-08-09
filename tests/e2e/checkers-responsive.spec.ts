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
    await expect(page.locator('.progress-dot')).toHaveCount(15);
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

test('623px phone portrait uses non-overlapping compact 48px controls without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 623, height: 900 });
  await openFullLocalCheckers(page, true);

  await expect(page.getByRole('grid', { name: '跳棋星形棋盤' })).toHaveCount(0);
  const overview = page.getByRole('img', { name: '跳棋星形棋盤總覽' });
  await expect(overview).toBeVisible();
  await expect(overview.locator('button')).toHaveCount(0);

  const pieces = page.getByRole('button', { name: /選擇紅方第 \d+ 顆玻璃珠/ });
  await expect(pieces).toHaveCount(10);
  await expectTargetsAtLeast48(pieces);
  await expectNoPositiveAreaOverlap(pieces, 'piece tray buttons');
  await pieces.first().click();

  const destinations = page.getByRole('button', { name: /移動到第 \d+ 個水波洞/ });
  await expectTargetsAtLeast48(destinations);
  await expectNoPositiveAreaOverlap(destinations, 'destination tray buttons');
  await expectNoHorizontalOverflow(page);
});

for (const viewport of [
  { width: 624, height: 900 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} uses 121 direct non-overlapping 48px holes`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openFullLocalCheckers(page);

    const board = page.getByRole('grid', { name: '跳棋星形棋盤' });
    await expect(board).toBeVisible();
    const holes = board.getByRole('gridcell');
    await expect(holes).toHaveCount(121);
    await expectTargetsAtLeast48(holes);

    await expectNoPositiveAreaOverlap(holes, 'direct holes');
    await expectNoHorizontalOverflow(page);
  });
}
