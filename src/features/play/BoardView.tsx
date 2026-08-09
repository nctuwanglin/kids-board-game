import type { Position } from '../../core/game/types';

export interface BoardCellViewModel {
  readonly position: Position;
  readonly piece: 'black' | 'white' | null;
  readonly selected: boolean;
  readonly legalDestination: boolean;
}

interface BoardViewProps {
  cells: readonly BoardCellViewModel[];
  size: number;
  disabled?: boolean;
  rotated?: boolean;
  shakeMarker?: number;
  onCellPress: (position: Position) => void;
}

function cellLabel(cell: BoardCellViewModel): string {
  if (cell.legalDestination) return '可以走到這裡';
  const place = `第 ${cell.position.row + 1} 列第 ${cell.position.col + 1} 格`;
  if (cell.piece === 'black') return `${place}，黑棋`;
  if (cell.piece === 'white') return `${place}，白棋`;
  return `${place}，空格`;
}

export function BoardView({
  cells,
  size,
  disabled = false,
  rotated = false,
  shakeMarker = 0,
  onCellPress,
}: BoardViewProps) {
  return (
    <div
      aria-label="黑白棋棋盤"
      className={`reversi-board board-size-${size}${size === 8 ? ' board-target-48' : ''}${rotated ? ' board-rotated' : ''}${shakeMarker > 0 ? ` shake shake-${shakeMarker % 2 === 0 ? 'even' : 'odd'}` : ''}`}
      data-target-cell-size={size === 8 ? '48px' : undefined}
      data-shake-marker={shakeMarker}
      role="grid"
      style={{ '--board-size': size } as React.CSSProperties}
    >
      {cells.map((cell) => (
        <button
          aria-label={cellLabel(cell)}
          aria-pressed={cell.selected}
          className={`board-cell${cell.legalDestination ? ' legal-cell' : ''}`}
          disabled={disabled}
          key={`${cell.position.row}-${cell.position.col}`}
          role="gridcell"
          type="button"
          onClick={() => onCellPress(cell.position)}
        >
          {cell.piece && (
            <span aria-hidden="true" className={`disc disc-${cell.piece}`} />
          )}
          {cell.legalDestination && <span aria-hidden="true" className="forest-berry">●</span>}
        </button>
      ))}
    </div>
  );
}
