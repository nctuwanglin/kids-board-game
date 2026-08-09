import { expect, test, type Locator, type Page } from 'playwright/test';

async function openChess(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: /城堡山谷/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: /8×8 完整對局/ }).click();
}

async function expectNoOverflow(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
}

async function expectTargets(targets: Locator, count: number): Promise<void> {
  await expect(targets).toHaveCount(count);
  const boxes = await targets.evaluateAll((items) => items.map((item) => {
    const rect = item.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
  }));
  for (const [index, box] of boxes.entries()) {
    expect(box.width, `target ${index + 1} width`).toBeGreaterThanOrEqual(48);
    expect(box.height, `target ${index + 1} height`).toBeGreaterThanOrEqual(48);
  }
  for (let a = 0; a < boxes.length; a += 1) {
    for (let b = a + 1; b < boxes.length; b += 1) {
      const overlapX = Math.min(boxes[a].right, boxes[b].right) - Math.max(boxes[a].left, boxes[b].left);
      const overlapY = Math.min(boxes[a].bottom, boxes[b].bottom) - Math.max(boxes[a].top, boxes[b].top);
      expect(overlapX > 0 && overlapY > 0, `targets ${a + 1}/${b + 1} overlap`).toBe(false);
    }
  }
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} renders 64 non-overlapping 48px chess squares`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openChess(page);
    const board = page.getByRole('grid', { name: '西洋棋城堡棋盤' });
    await expect(board).toBeVisible();
    await expectTargets(board.getByRole('gridcell'), 64);
    await expectNoOverflow(page);
  });
}

test('375px phone uses non-overlapping compact 48px controls and remains playable', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openChess(page);
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect(page.getByRole('img', { name: '西洋棋棋盤總覽' })).toBeVisible();
  const pieces = page.getByRole('button', { name: /選擇白方.*棋/ });
  await expectTargets(pieces, 16);
  await pieces.filter({ hasText: '♙' }).first().click();
  const destinations = page.getByRole('button', { name: /移動到.*格/ });
  await expect(destinations.first()).toBeVisible();
  const count = await destinations.count();
  await expectTargets(destinations, count);
  await destinations.first().click();
  await expect(page.getByText('換你囉')).toBeVisible();
  await expectNoOverflow(page);
});
