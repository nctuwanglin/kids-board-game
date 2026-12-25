import type { Position } from '../../core/game/types';
import { cellLabel, type BoardCellViewModel } from './BoardView';

interface CompactChessViewProps {
  readonly cells: readonly BoardCellViewModel[];
  readonly disabled?: boolean;
  readonly rotated?: boolean;
  readonly onPositionPress: (position: Position) => void;
}

export function CompactChessView({
  cells,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactChessViewProps) {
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
          </button>
        ))}
      </div>
    </div>
  );
}
