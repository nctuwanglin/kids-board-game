import type { Player, Position } from '../../core/game/types';
import { cellLabel, type BoardCellViewModel } from './BoardView';

interface CompactChessViewProps {
  readonly cells: readonly BoardCellViewModel[];
  readonly currentPlayer: Player;
  readonly disabled?: boolean;
  readonly rotated?: boolean;
  readonly onPositionPress: (position: Position) => void;
}

function squareName(position: Position): string {
  return `${'abcdefgh'[position.col]}${8 - position.row}`;
}

export function CompactChessView({
  cells,
  currentPlayer,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactChessViewProps) {
  const selected = cells.find((cell) => cell.selected);
  const pieces = cells.filter((cell) => (
    cell.pieceClassName?.includes(`chess-piece-${currentPlayer}`)
  ));
  const destinations = cells.filter((cell) => cell.legalDestination);
  const badge = (cell: BoardCellViewModel) => {
    const number = (selected ? destinations : pieces).indexOf(cell) + 1;
    return number ? <b aria-hidden="true" className={`move-badge badge-${number % 4}`}>{number}</b> : null;
  };
  const sideName = currentPlayer === 'first' ? '白方' : '黑方';

  return (
    <div
      className={`compact-chess${rotated ? ' compact-board-rotated' : ''}`}
      data-board-orientation={rotated ? 'second-player' : 'first-player'}
    >
      <div
        aria-label={`西洋棋棋盤總覽${rotated ? '，第二位玩家方向' : ''}`}
        className="compact-chess-overview"
        role="group"
      >
        {cells.map((cell) => (
          <button type="button" disabled={disabled}
            aria-label={cellLabel(cell)} aria-pressed={cell.selected}
            onClick={() => onPositionPress(cell.position)}
            className={`compact-chess-overview-cell board-readable-content ${cell.feedback ?? ''}${cell.squareShade ? ` is-${cell.squareShade}` : ''}${cell.selected ? ' is-selected' : ''}${cell.legalDestination ? ' is-legal' : ''}${cell.captureDestination ? ' is-capture' : ''}`}
            key={`${cell.position.row}-${cell.position.col}`}
          >
            {cell.pieceGlyph && <span className={cell.pieceClassName}><span className="piece-glyph">{cell.pieceGlyph}</span></span>}
            {badge(cell)}
          </button>
        ))}
      </div>

      <section aria-label="手機西洋棋操作盤" className="compact-chess-controls">
        {selected ? (
          <>
            <div className="compact-chess-heading">
              <strong>選一塊亮起來的石板</strong>
              <button
                className="compact-chess-change"
                disabled={disabled}
                type="button"
                onClick={() => onPositionPress(selected.position)}
              >
                換一位夥伴
              </button>
            </div>
            <div className="compact-chess-tray" aria-label="可以到達的城堡石板">
              {destinations.map((cell) => (
                <button
                  aria-label={`移動到${squareName(cell.position)}格${cell.captureDestination ? '並吃棋' : ''}`}
                  className={`compact-chess-target compact-chess-destination${cell.captureDestination ? ' is-capture' : ''} ${cell.feedback ?? ''}`}
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true">{cell.captureDestination ? '⚔' : '◇'}</span>
                  {badge(cell)}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <strong>先選一位{sideName}城堡夥伴</strong>
            <div className="compact-chess-tray" aria-label={`選擇${sideName}棋子`}>
              {pieces.map((cell) => (
                <button
                  aria-label={`選擇${cell.label?.split('，').slice(1).join('，')}，${squareName(cell.position)}`}
                  className="compact-chess-target compact-chess-piece"
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true" className={cell.pieceClassName}><span className="piece-glyph">{cell.pieceGlyph}</span></span>
                  {badge(cell)}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
