import { render } from '@testing-library/react';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync } from 'node:fs';
import { BoardView, type BoardCellViewModel } from '../../src/features/play/BoardView';
import { CompactCheckersView } from '../../src/features/play/CompactCheckersView';
import { CompactChessView } from '../../src/features/play/CompactChessView';
import { CompactXiangqiView } from '../../src/features/play/CompactXiangqiView';

const appCss = readFileSync('src/app/app.css', 'utf8');

function cell(pieceClassName: string): BoardCellViewModel {
  return {
    position: { row: 0, col: 0 },
    piece: 'black',
    pieceGlyph: '將',
    pieceClassName,
    pieceSideCue: '紅',
    terrainCue: '河',
    selected: false,
    legalDestination: false,
  };
}

it.each([
  'reversi-board',
  'jungle-board',
  'checkers-board',
  'chess-board',
  'xiangqi-board',
])('counter-rotates actual readable content on the rotated direct %s', (boardClassName) => {
  const { container } = render(
    <BoardView
      boardClassName={boardClassName}
      cells={[cell(`${boardClassName}-piece`)]}
      cols={1}
      onCellPress={() => undefined}
      rotated
      rows={1}
      size={1}
    />,
  );

  const board = container.querySelector(`.${boardClassName}`);
  expect(board).toHaveClass('board-rotated');
  expect(board?.querySelectorAll('.board-readable-content').length).toBeGreaterThan(0);
  expect(board?.querySelector('.board-readable-content')).toHaveTextContent(/將|河/);
  expect(appCss).toMatch(
    /\.board-rotated\s+\.board-readable-content\s*\{[^}]*transform:\s*rotate\(180deg\)/,
  );
});

it('counter-rotates actual glyphs and Chinese labels in every rotated compact overview', () => {
  const checkers = render(
    <CompactCheckersView
      cells={[cell('checkers-marble-first')]}
      currentPlayer="first"
      onPositionPress={() => undefined}
      rotated
    />,
  );
  const chess = render(
    <CompactChessView
      cells={[cell('chess-piece-first')]}
      currentPlayer="first"
      onPositionPress={() => undefined}
      rotated
    />,
  );
  const xiangqi = render(
    <CompactXiangqiView
      cells={[cell('xiangqi-piece-first')]}
      currentPlayer="first"
      onPositionPress={() => undefined}
      rotated
    />,
  );

  for (const view of [checkers, chess, xiangqi]) {
    const overview = view.container.querySelector('[role="group"]');
    expect(overview?.querySelectorAll('.board-readable-content').length).toBeGreaterThan(0);
  }
  expect(xiangqi.container.querySelector('.compact-xiangqi-river'))
    .toHaveClass('board-readable-content');
  expect(appCss).toMatch(
    /\.compact-board-rotated\s+\.board-readable-content\s*\{[^}]*transform:\s*rotate\(180deg\)/,
  );
});
