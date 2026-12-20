import type { Position } from '../../core/game/types';

export interface BoardCellViewModel {
  readonly feedback?: string;
  readonly position: Position;
  readonly piece: 'black' | 'white' | null;
  readonly pieceGlyph?: string;
  readonly pieceClassName?: string;
  readonly pieceSideCue?: string;
  readonly label?: string;
  readonly legalLabel?: string;
  readonly captureDestination?: boolean;
  readonly checkedKing?: boolean;
  readonly squareShade?: 'light' | 'dark';
  readonly palaceLine?: 'forward' | 'back' | 'cross';
  readonly riverBoundary?: boolean;
  readonly terrain?: 'land' | 'water' | 'trap' | 'den';
  readonly terrainOwner?: 'first' | 'second';
  readonly terrainCue?: string;
  readonly columnSpan?: number;
  readonly selected: boolean;
  readonly legalDestination: boolean;
}

interface BoardViewProps {
  cells: readonly BoardCellViewModel[];
  size: number;
  rows?: number;
  cols?: number;
  boardLabel?: string;
  boardClassName?: string;
  target48?: boolean;
  disabled?: boolean;
  rotated?: boolean;
  shakeMarker?: number;
  onCellPress: (position: Position) => void;
}

export function cellLabel(cell: BoardCellViewModel): string {
  if (cell.legalDestination) return cell.legalLabel ?? '可以走到這裡';
  if (cell.label) return cell.label;
  const place = `第 ${cell.position.row + 1} 列第 ${cell.position.col + 1} 格`;
  if (cell.piece === 'black') return `${place}，黑棋`;
  if (cell.piece === 'white') return `${place}，白棋`;
  return `${place}，空格`;
}

export function BoardView({
  cells,
  size,
  rows = size,
  cols = size,
  boardLabel = '黑白棋棋盤',
  boardClassName = 'reversi-board',
  target48 = size === 8,
  disabled = false,
  rotated = false,
  shakeMarker = 0,
  onCellPress,
}: BoardViewProps) {
  return (
    <div
      aria-label={`${boardLabel}${rotated ? '，第二位玩家方向' : ''}`}
      className={`${boardClassName} board-size-${size}${target48 ? ' board-target-48' : ''}${rotated ? ' board-rotated' : ''}`}
      data-target-cell-size={target48 ? '48px' : undefined}
      data-board-columns={cols}
      data-board-rows={rows}
      data-board-orientation={rotated ? 'second-player' : 'first-player'}
      data-shake-marker={shakeMarker}
      role="grid"
      style={{ '--board-size': size, '--board-cols': cols, '--board-rows': rows } as React.CSSProperties}
    >
      {boardClassName === 'morris-board' && <svg className="morris-lines" viewBox="0 0 300 300" aria-hidden="true">
        <path d="M50 50H250V250H50ZM50 150H250M150 50V250M50 50L250 250M250 50L50 250" />
      </svg>}
      {boardClassName === 'xiangqi-board' && (
        <span aria-hidden="true" className="xiangqi-river-label board-readable-content">楚河漢界</span>
      )}
      {cells.map((cell) => (
        <button
          aria-label={cellLabel(cell)}
          aria-pressed={cell.selected}
          className={`board-cell ${cell.feedback ?? ''}${cell.terrain ? ` terrain-${cell.terrain}` : ''}${cell.terrainOwner ? ` terrain-owner-${cell.terrainOwner}` : ''}${cell.squareShade ? ` chess-square-${cell.squareShade}` : ''}${cell.palaceLine ? ` xiangqi-palace-${cell.palaceLine}` : ''}${cell.riverBoundary ? ' xiangqi-river-boundary' : ''}${cell.legalDestination ? ' legal-cell' : ''}${cell.captureDestination ? ' capture-cell' : ''}${cell.checkedKing ? ' checked-king-cell' : ''}`}
          disabled={disabled}
          key={`${cell.position.row}-${cell.position.col}`}
          role="gridcell"
          style={cell.columnSpan ? {
            gridColumn: `${cell.position.col + 1} / span ${cell.columnSpan}`,
            gridRow: cell.position.row + 1,
          } : undefined}
          type="button"
          onClick={() => onCellPress(cell.position)}
        >
          {cell.palaceLine && <span aria-hidden="true" className="xiangqi-palace-line" />}
          {cell.terrainCue && (
            <span aria-hidden="true" className="terrain-cue board-readable-content">
              {cell.terrainCue}
            </span>
          )}
          {cell.piece && (
            <span aria-hidden="true" className={`disc disc-${cell.piece} board-readable-content`} />
          )}
          {cell.pieceGlyph && (
            <span aria-hidden="true" className={cell.pieceClassName}>
              <span className="piece-glyph board-readable-content">{cell.pieceClassName?.startsWith('animal-')
                ? <>{cell.pieceGlyph.slice(0, -1)}<small>{cell.pieceGlyph.slice(-1)}</small></>
                : cell.pieceGlyph}</span>
              {cell.pieceSideCue && (
                <span className="side-cue board-readable-content">{cell.pieceSideCue}</span>
              )}
            </span>
          )}
          {cell.legalDestination && (
            <span aria-hidden="true" className="forest-berry board-readable-content">●</span>
          )}
        </button>
      ))}
    </div>
  );
}
