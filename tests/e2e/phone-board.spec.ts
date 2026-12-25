import { expect, test, type Page } from 'playwright/test';

// What Safari leaves for the page on these phones, not the size of the whole screen.
const PHONES = [
  { name: 'iPhone 13–15', width: 390, height: 664 },
  { name: 'iPhone 16', width: 393, height: 659 },
  { name: 'iPhone Pro Max', width: 440, height: 763 },
  { name: 'iPhone mini', width: 375, height: 629 },
];
const BOARD = [
  '.morris-board', '.grape-play', '.reversi-board', '.jungle-board',
  '.checkers-overview', '.compact-xiangqi-overview', '.xiangqi-board', '.compact-chess-overview', '.chess-board',
].join(',');

async function open(page: Page, game: number): Promise<void> {
  await page.goto('/');
  await page.locator('.kingdom-card').nth(game).click();
  await page.locator('.quick-start').click();
  await expect(page.locator('.replay')).toBeVisible();
}

for (const phone of PHONES) {
  test(`${phone.name}: every board is fully visible and nothing covers it`, async ({ page }) => {
    await page.setViewportSize(phone);
    for (let game = 0; game < 7; game += 1) {
      await open(page, game);
      const report = await page.evaluate((selector) => {
        const board = document.querySelector(selector)!;
        const box = board.getBoundingClientRect();
        const covered = [...board.querySelectorAll('button:enabled')].filter((cell) => {
          const { left, top, width, height } = cell.getBoundingClientRect();
          const hit = document.elementFromPoint(left + width / 2, top + height / 2);
          return !hit || !(cell === hit || cell.contains(hit));
        }).length;
        return {
          board: board.className, top: box.top, bottom: box.bottom, covered,
          tools: document.querySelector('.game-tools')!.getBoundingClientRect().top,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      }, BOARD);
      expect(report.top, report.board).toBeGreaterThanOrEqual(0);
      expect(report.bottom, report.board).toBeLessThanOrEqual(phone.height);
      expect(report.bottom, report.board).toBeLessThanOrEqual(report.tools);
      expect(report.covered, report.board).toBe(0);
      expect(report.sideways, report.board).toBe(0);
    }
  });
}

test('a child plays xiangqi by tapping the board on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, 5);
  const points = page.locator('.compact-xiangqi-overview-cell');
  await points.nth(9 * 9 + 1).click();
  await points.nth(7 * 9 + 2).click();
  await expect(points.nth(7 * 9 + 2)).toHaveAccessibleName(/紅方/);
  await expect(page.locator('.current-player')).toHaveText('紅方輪到你', { timeout: 10_000 });
});
