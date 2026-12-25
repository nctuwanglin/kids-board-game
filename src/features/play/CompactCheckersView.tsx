import { useRef } from 'react';
import type { Player, Position } from '../../core/game/types';
import { cellLabel, type BoardCellViewModel } from './BoardView';

interface CompactCheckersViewProps {
  readonly cells: readonly BoardCellViewModel[];
  readonly currentPlayer: Player;
  readonly disabled?: boolean;
  readonly rotated?: boolean;
  readonly onPositionPress: (position: Position) => void;
}

function positionStyle(position: Position): React.CSSProperties {
  return {
    gridColumn: `${position.col + 1} / span 2`,
    gridRow: position.row + 1,
  };
}

/**
 * A hole is smaller than a finger, so a tap that lands beside a marble or a lit hole
 * counts for the nearest one within a hole's width.
 */
export function nearestTarget(
  holes: readonly { readonly x: number; readonly y: number; readonly size: number; readonly active: boolean }[],
  x: number,
  y: number,
): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  holes.forEach((hole, index) => {
    const distance = Math.hypot(hole.x - x, hole.y - y);
    if (!hole.active || distance > hole.size * 1.3 || distance >= bestDistance) return;
    best = index;
    bestDistance = distance;
  });
  return best;
}

export function CompactCheckersView({
  cells,
  currentPlayer,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactCheckersViewProps) {
  const board = useRef<HTMLDivElement>(null);
  const press = (index: number, event: React.MouseEvent) => {
    event.stopPropagation();
    const active = (cell?: BoardCellViewModel) => !!cell
      && (!!cell.legalDestination || !!cell.selected || !!cell.pieceClassName?.includes(`marble-${currentPlayer}`));
    // Keyboard and screen reader presses carry no position and always mean the focused hole.
    if (event.detail > 0 && !active(cells[index])) {
      const holes = [...board.current!.querySelectorAll('button')].map((hole, position) => {
        const { left, top, width, height } = hole.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2, size: width, active: active(cells[position]) };
      });
      const near = nearestTarget(holes, event.clientX, event.clientY);
      if (near >= 0) return onPositionPress(cells[near].position);
    }
    if (index >= 0) onPositionPress(cells[index].position);
  };

  return (
    <div
      className={`compact-checkers${rotated ? ' compact-board-rotated' : ''}`}
      data-board-orientation={rotated ? 'second-player' : 'first-player'}
    >
      <div
        aria-label={`跳棋星形棋盤總覽${rotated ? '，第二位玩家方向' : ''}`}
        className="checkers-overview"
        role="group"
        ref={board}
        onClick={(event) => { if (!disabled) press(-1, event); }}
      >
        {cells.map((cell, index) => (
          <button type="button" disabled={disabled}
            aria-label={cellLabel(cell)} aria-pressed={cell.selected}
            onClick={(event) => press(index, event)}
            className={`checkers-overview-hole board-readable-content ${cell.feedback ?? ''}${cell.selected ? ' is-selected' : ''}${cell.legalDestination ? ' is-legal' : ''}`}
            key={`${cell.position.row}-${cell.position.col}`}
            style={positionStyle(cell.position)}
          >
            {cell.pieceGlyph ? <span className={cell.pieceClassName}><span className="piece-glyph">{cell.pieceGlyph}</span></span> : (cell.legalDestination ? '●' : '◌')}
          </button>
        ))}
      </div>
    </div>
  );
}
