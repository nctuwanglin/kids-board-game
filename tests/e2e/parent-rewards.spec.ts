import { expect, test, type Page } from 'playwright/test';

async function unlockParentArea(page: Page): Promise<void> {
  const gate = page.getByRole('button', { name: '進入家長專區' });
  await gate.hover();
  await page.mouse.down();
  await expect(page.getByText(/請繼續按住，還有 [12] 秒/)).toBeVisible({ timeout: 1_500 });
  await expect(page.getByRole('heading', { name: '家長專區' })).toBeVisible({ timeout: 3_500 });
  await page.mouse.up();
}

test('first lesson unlocks a fixed sticker and parent settings persist through reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /黑白竹谷/ }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: /黑白棋子認識站/ }).click();
  await page.getByRole('button', { name: '拿起白棋找位置' }).click();
  await page.getByRole('gridcell', { name: '可以走到這裡' }).first().click();

  await expect(page.getByText(/新貼紙來了：熊貓竹葉/)).toBeVisible();
  await page.getByRole('button', { name: '關閉貼紙提示' }).click();
  await expect(page.getByText('換你囉')).toBeHidden({ timeout: 3_000 });
  await page.getByRole('button', { name: /回森林地圖/ }).click();
  await page.getByRole('button', { name: /我的樹屋/ }).click();

  const sticker = page.getByRole('button', { name: '熊貓竹葉，完成黑白棋子認識站' });
  await expect(sticker).toBeVisible();
  await sticker.click();
  await page.getByRole('button', { name: '樹屋布置區' }).click();
  await expect(page.getByRole('img', { name: '樹屋裡的熊貓竹葉' })).toBeVisible();
  await page.getByRole('button', { name: '關閉貼紙提示' }).click();
  await page.getByRole('button', { name: '收回收藏冊' }).click();
  await expect(page.getByRole('img', { name: '樹屋裡的熊貓竹葉' })).toHaveCount(0);
  await page.getByRole('button', { name: '關閉貼紙提示' }).click();

  await page.getByRole('button', { name: '回森林地圖' }).click();
  await page.getByRole('button', { name: '家長專區' }).click();
  await unlockParentArea(page);
  await expect(page.getByRole('heading', { name: '黑白棋：完成 1／4 階段' })).toBeVisible();
  await expect(page.getByRole('list', { name: '黑白棋已學會的概念' }))
    .toContainText('走一步，把白棋翻成黑棋');

  await page.getByRole('combobox', { name: '森林夥伴難度' }).selectOption('expert');
  await page.getByRole('checkbox', { name: '語音引導' }).uncheck();
  await page.getByRole('combobox', { name: '休息提醒' }).selectOption('0');

  await page.reload();
  await page.getByRole('button', { name: '家長專區' }).click();
  await unlockParentArea(page);
  await expect(page.getByRole('combobox', { name: '森林夥伴難度' })).toHaveValue('expert');
  await expect(page.getByRole('checkbox', { name: '語音引導' })).not.toBeChecked();
  await expect(page.getByRole('combobox', { name: '休息提醒' })).toHaveValue('0');
  await expect(page.getByRole('heading', { name: '黑白棋：完成 1／4 階段' })).toBeVisible();
});
