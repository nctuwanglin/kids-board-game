import { render, screen } from '@testing-library/react';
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
