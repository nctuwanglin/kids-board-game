import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createDefaultAppData } from '../../src/core/storage/schema';
import { completeLesson } from '../../src/features/lessons/progress';
import { ForestMap } from '../../src/features/map/ForestMap';

it('shows all seven open kingdoms and the rabbit profile', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.getByText('將軍竹林')).toBeVisible();
  expect(screen.getByText('城堡山谷')).toBeVisible();
  expect(screen.getByText('彩虹池塘')).toBeVisible();
  expect(screen.getByText('勇者草原')).toBeVisible();
  expect(screen.getByText('黑白竹谷')).toBeVisible();
  expect(screen.getByText('葡萄小園')).toBeVisible();
  expect(screen.getByText('三子花園')).toBeVisible();
  expect(screen.getByLabelText('小兔子棋手')).toBeVisible();
});

it('opens the rabbit treehouse from a 48px map entry', async () => {
  const onOpenTreehouse = vi.fn();
  const user = userEvent.setup();
  render(<ForestMap onSelect={() => undefined} onOpenTreehouse={onOpenTreehouse} />);

  const entry = screen.getByRole('button', { name: /我的樹屋/ });
  expect(entry).toHaveAttribute('data-target-size', '48px');
  expect(entry).toHaveTextContent('🐰');
  await user.click(entry);
  expect(onOpenTreehouse).toHaveBeenCalledOnce();
});

it('uses only the top treehouse and parent entries without a duplicate bottom navigation', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.queryByRole('navigation', { name: '主要導覽' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /我的樹屋/ })).toBeVisible();
  expect(screen.getByRole('button', { name: '家長專區' })).toBeVisible();
  expect(screen.queryByRole('button', { name: '寶物' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '家長設定' })).not.toBeInTheDocument();
});

it('shows a distinct picture signature for every kingdom', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.getByLabelText('象棋棋子圖案')).toBeVisible();
  expect(screen.getByLabelText('西洋棋棋子圖案')).toBeVisible();
  expect(screen.getByLabelText('跳棋彩色彈珠圖案')).toBeVisible();
  expect(screen.getByLabelText('鬥獸棋森林圖案')).toBeVisible();
  expect(screen.getByLabelText('黑白棋圓棋圖案')).toBeVisible();
  expect(screen.getByLabelText('葡萄棋圖案')).toBeVisible();
  expect(screen.getByLabelText('三子棋連線圖案')).toBeVisible();
});

it('selects the matching game when every kingdom card is clicked', async () => {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  render(<ForestMap onSelect={onSelect} />);

  await user.click(screen.getByRole('button', { name: /將軍竹林/ }));
  await user.click(screen.getByRole('button', { name: /城堡山谷/ }));
  await user.click(screen.getByRole('button', { name: /彩虹池塘/ }));
  await user.click(screen.getByRole('button', { name: /勇者草原/ }));
  await user.click(screen.getByRole('button', { name: /黑白竹谷/ }));
  await user.click(screen.getByRole('button', { name: /葡萄小園/ }));
  await user.click(screen.getByRole('button', { name: /三子花園/ }));

  expect(onSelect).toHaveBeenNthCalledWith(1, 'xiangqi');
  expect(onSelect).toHaveBeenNthCalledWith(2, 'chess');
  expect(onSelect).toHaveBeenNthCalledWith(3, 'checkers');
  expect(onSelect).toHaveBeenNthCalledWith(4, 'jungle');
  expect(onSelect).toHaveBeenNthCalledWith(5, 'reversi');
  expect(onSelect).toHaveBeenNthCalledWith(6, 'grape');
  expect(onSelect).toHaveBeenNthCalledWith(7, 'morris');
});

it('shows all four lesson dots without locking any kingdom', () => {
  const data = completeLesson(createDefaultAppData(), 'xiangqi-pieces');
  const { container } = render(<ForestMap data={data} onSelect={() => undefined} />);

  for (const gameName of ['象棋', '西洋棋', '跳棋', '鬥獸棋', '黑白棋', '葡萄棋', '三子棋']) {
    const kingdom = screen.getByRole('button', { name: new RegExp(gameName) });
    expect(kingdom).toBeEnabled();
    expect(kingdom).not.toHaveAttribute('aria-disabled', 'true');
    expect(kingdom.querySelectorAll('.progress-dot')).toHaveLength(4);
    expect(kingdom.querySelector('[aria-label*="課程進度"]')).toBeInTheDocument();
  }
  expect(container.querySelectorAll('.progress-dot')).toHaveLength(28);
  expect(screen.getByLabelText('象棋課程進度，完成 1／4')).toBeVisible();
});

it('distinguishes three finished lessons from all four lessons', () => {
  let data = createDefaultAppData();
  for (const id of ['morris-pieces', 'morris-step', 'morris-line']) data = completeLesson(data, id);
  const view = render(<ForestMap data={data} onSelect={() => undefined} />);
  expect(screen.getByLabelText('三子棋課程進度，完成 3／4')).toBeVisible();
  view.rerender(<ForestMap data={completeLesson(data, 'morris-full')} onSelect={() => undefined} />);
  expect(screen.getByLabelText('三子棋課程進度，完成 4／4')).toBeVisible();
});
