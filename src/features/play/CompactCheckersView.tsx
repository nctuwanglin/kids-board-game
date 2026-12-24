import type { Player, Position } from '../../core/game/types';
import type { BoardCellViewModel } from './BoardView';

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

export function CompactCheckersView({
  cells,
  currentPlayer,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactCheckersViewProps) {
  const selected = cells.find((cell) => cell.selected);
  const pieces = cells.filter((cell) => (
    cell.pieceClassName?.includes(`checkers-marble-${currentPlayer}`)
  ));
  const destinations = cells.filter((cell) => cell.legalDestination);
  const playerName = currentPlayer === 'first' ? '紅方' : '藍方';

  return (
    <div
      className={`compact-checkers${rotated ? ' compact-board-rotated' : ''}`}
      data-board-orientation={rotated ? 'second-player' : 'first-player'}
    >
      <div
        aria-label={`跳棋星形棋盤總覽${rotated ? '，第二位玩家方向' : ''}`}
        className="checkers-overview"
        role="img"
      >
        {cells.map((cell) => (
          <span
            aria-hidden="true"
            className={`checkers-overview-hole board-readable-content${cell.selected ? ' is-selected' : ''}${cell.legalDestination ? ' is-legal' : ''}`}
            key={`${cell.position.row}-${cell.position.col}`}
            style={positionStyle(cell.position)}
          >
            {cell.pieceGlyph ? <span className={cell.pieceClassName}><span className="piece-glyph">{cell.pieceGlyph}</span></span> : (cell.legalDestination ? '●' : '◌')}
          </span>
        ))}
      </div>

      <section aria-label="手機跳棋操作盤" className="compact-checkers-controls">
        {selected ? (
          <>
            <div className="compact-checkers-heading">
              <strong>選一個亮起來的水波洞</strong>
              <button
                className="compact-checkers-change"
                disabled={disabled}
                type="button"
                onClick={() => onPositionPress(selected.position)}
              >
                換一顆玻璃珠
              </button>
            </div>
            <div className="compact-checkers-tray" aria-label="可以到達的水波洞">
              {destinations.map((cell, index) => (
                <button
                  aria-label={`移動到第 ${index + 1} 個水波洞`}
                  className="compact-checkers-target compact-checkers-destination"
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true">◌</span>
                  <small>{index + 1}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <strong>先選一顆{playerName}玻璃珠</strong>
            <div className="compact-checkers-tray" aria-label={`選擇${playerName}玻璃珠`}>
              {pieces.map((cell, index) => (
                <button
                  aria-label={`選擇${playerName}第 ${index + 1} 顆玻璃珠`}
                  className="compact-checkers-target compact-checkers-piece"
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true" className={cell.pieceClassName}><span className="piece-glyph">{cell.pieceGlyph}</span></span>
                  <small>{index + 1}</small>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
