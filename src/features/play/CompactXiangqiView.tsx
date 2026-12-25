import type { Position } from '../../core/game/types';
import { cellLabel, type BoardCellViewModel } from './BoardView';

interface CompactXiangqiViewProps {
  readonly cells: readonly BoardCellViewModel[];
  readonly disabled?: boolean;
  readonly rotated?: boolean;
  readonly onPositionPress: (position: Position) => void;
}

export function CompactXiangqiView({
  cells,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactXiangqiViewProps) {
  return (
    <div
      className={`compact-xiangqi${rotated ? ' compact-board-rotated' : ''}`}
      data-board-orientation={rotated ? 'second-player' : 'first-player'}
    >
      <div
        aria-label={`象棋棋盤總覽${rotated ? '，第二位玩家方向' : ''}`}
        className="compact-xiangqi-overview"
        role="group"
      >
        <span aria-hidden="true" className="compact-xiangqi-river board-readable-content">楚河漢界</span>
        {cells.map((cell) => (
          <button type="button" disabled={disabled}
            aria-label={cellLabel(cell)} aria-pressed={cell.selected}
            onClick={() => onPositionPress(cell.position)}
            className={`compact-xiangqi-overview-cell board-readable-content ${cell.feedback ?? ''}${cell.pieceClassName?.includes('-first') ? ' is-red' : ''}${cell.pieceClassName?.includes('-second') ? ' is-black' : ''}${cell.selected ? ' is-selected' : ''}${cell.legalDestination ? ' is-legal' : ''}${cell.captureDestination ? ' is-capture' : ''}${cell.checkedKing ? ' is-check' : ''}`}
            key={`${cell.position.row}-${cell.position.col}`}
          >
            {cell.pieceGlyph}
          </button>
        ))}
      </div>
    </div>
  );
}
