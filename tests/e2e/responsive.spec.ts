import { expect, test, type Page } from 'playwright/test';

async function expectNoHorizontalOverflow(page: Page, state: string): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth, `${state}: document width`).toBeLessThanOrEqual(dimensions.clientWidth);
}

async function expectChildControlsAtLeast48(page: Page, state: string): Promise<void> {
  const controls = page.locator([
    'main button:visible:not(:disabled)',
    'main [role="button"]:visible:not([aria-disabled="true"])',
  ].join(','));
  for (let index = 0; index < await controls.count(); index += 1) {
    await expect(controls.nth(index)).toHaveAccessibleName(/\S/);
  }

  const issues = await page.locator('main').evaluate((main) => {
    const visible = (element: Element): element is HTMLElement => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return box.width > 0 && box.height > 0
        && style.visibility !== 'hidden' && style.display !== 'none';
    };
    return [...main.querySelectorAll<HTMLElement>('button:not(:disabled), [role="button"]:not([aria-disabled="true"])')]
      .filter(visible)
      .flatMap((control) => {
        const box = control.getBoundingClientRect();
        const name = control.getAttribute('aria-label') || control.textContent?.trim() || control.tagName;
        const problems: string[] = [];
        if (box.width < 48 || box.height < 48) {
          problems.push(`${name}: ${box.width}×${box.height}`);
        }
        if (box.left < -0.5 || box.right > document.documentElement.clientWidth + 0.5) {
          problems.push(`${name}: outside viewport (${box.left}..${box.right})`);
        }
        return problems;
      });
  });
  expect(issues, `${state}: ${issues.join('\n')}`).toEqual([]);
}

async function expectResponsiveState(page: Page, state: string): Promise<void> {
  await expectNoHorizontalOverflow(page, state);
  await expectChildControlsAtLeast48(page, state);
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`${viewport.width}×${viewport.height} keeps the child flow square, reachable, and 48px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: '主要導覽' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /我的樹屋/ })).toBeVisible();
    await expect(page.getByRole('button', { name: '家長專區' })).toBeVisible();
    await expectResponsiveState(page, 'forest map');

    await page.getByRole('button', { name: /黑白竹谷/ }).click();
    await expectResponsiveState(page, 'mode picker');
    await page.getByRole('button', { name: '兩個人輪流玩' }).click();
    await expectResponsiveState(page, 'activity picker');
    await page.getByRole('button', { name: /8×8 自由對局/ }).click();

    const board = page.getByRole('grid', { name: '黑白棋棋盤' });
    await expect(board).toBeVisible();
    const box = await board.boundingBox();
    expect(box, 'board has measurable geometry').not.toBeNull();
    expect(Math.abs(box!.width - box!.height), 'board remains square within one pixel')
      .toBeLessThanOrEqual(1);
    await expectResponsiveState(page, 'game board');
  });
}
