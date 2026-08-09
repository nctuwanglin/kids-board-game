import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ForestMap } from '../../src/features/map/ForestMap';

it('shows all five open kingdoms and the rabbit profile', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.getByText('將軍竹林')).toBeVisible();
  expect(screen.getByText('城堡山谷')).toBeVisible();
  expect(screen.getByText('彩虹池塘')).toBeVisible();
  expect(screen.getByText('勇者草原')).toBeVisible();
  expect(screen.getByText('黑白竹谷')).toBeVisible();
  expect(screen.getByLabelText('小兔子棋手')).toBeVisible();
});

it('shows a distinct picture signature for every kingdom', () => {
  render(<ForestMap onSelect={() => undefined} />);

  expect(screen.getByLabelText('象棋棋子圖案')).toBeVisible();
  expect(screen.getByLabelText('西洋棋棋子圖案')).toBeVisible();
  expect(screen.getByLabelText('跳棋彩色彈珠圖案')).toBeVisible();
  expect(screen.getByLabelText('鬥獸棋森林圖案')).toBeVisible();
  expect(screen.getByLabelText('黑白棋圓棋圖案')).toBeVisible();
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

  expect(onSelect).toHaveBeenNthCalledWith(1, 'xiangqi');
  expect(onSelect).toHaveBeenNthCalledWith(2, 'chess');
  expect(onSelect).toHaveBeenNthCalledWith(3, 'checkers');
  expect(onSelect).toHaveBeenNthCalledWith(4, 'jungle');
  expect(onSelect).toHaveBeenNthCalledWith(5, 'reversi');
});
