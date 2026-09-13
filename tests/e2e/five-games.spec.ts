import { expect, test, type Page } from 'playwright/test';

const GAMES = [
  {
    game: '象棋', kingdom: /將軍竹林/, activity: /9×10 自由對局/,
    heading: '將軍竹林象棋局', board: '象棋楚河漢界棋盤',
  },
  {
    game: '西洋棋', kingdom: /城堡山谷/, activity: /8×8 自由對局/,
    heading: '城堡山谷棋局', board: '西洋棋城堡棋盤',
  },
  {
    game: '跳棋', kingdom: /彩虹池塘/, activity: /121 洞自由對局/,
    heading: '彩虹池塘棋局', board: '跳棋星形棋盤',
  },
  {
    game: '鬥獸棋', kingdom: /勇者草原/, activity: /7×9 自由對局/,
    heading: '勇者草原棋局', board: '鬥獸棋棋盤',
  },
  {
    game: '黑白棋', kingdom: /黑白竹谷/, activity: /8×8 自由對局/,
    heading: '黑白竹谷棋局', board: '黑白棋棋盤',
  },
  {
    game: '葡萄棋', kingdom: /葡萄小園/, activity: /15 顆葡萄自由對局/,
    heading: '葡萄小園棋局', board: '葡萄棋棋盤',
  },
  {
    game: '三子棋', kingdom: /三子花園/, activity: /三子棋自由對局/,
    heading: '三子花園棋局', board: '三子棋棋盤',
  },
] as const;

async function openSinglePlayer(
  page: Page,
  game: (typeof GAMES)[number],
): Promise<void> {
  await page.getByRole('button', { name: game.kingdom }).click();
  await page.getByRole('button', { name: '單人對森林夥伴' }).click();
  await page.getByRole('button', { name: /動動腦/ }).click();
  await page.getByRole('button', { name: game.activity }).click();
}

async function openLocalTwoPlayer(
  page: Page,
  game: (typeof GAMES)[number],
): Promise<void> {
  await page.getByRole('button', { name: game.kingdom }).click();
  await page.getByRole('button', { name: '兩個人輪流玩' }).click();
  await page.getByRole('button', { name: game.activity }).click();
}

for (const game of GAMES) {
  test(`${game.game} reaches both NPC and local two-player boards`, async ({ page }) => {
    await page.goto('/');
    await openSinglePlayer(page, game);
    await expect(page.getByRole('heading', { name: game.heading })).toBeVisible();
    await expect(page.getByRole(game.game === '葡萄棋' ? 'group' : 'grid', { name: game.board })).toBeVisible();

    await page.getByRole('button', { name: /回森林地圖/ }).click();
    await openLocalTwoPlayer(page, game);
    await expect(page.getByRole('heading', { name: game.heading })).toBeVisible();
    await expect(page.getByRole(game.game === '葡萄棋' ? 'group' : 'grid', { name: game.board })).toBeVisible();
  });
}
