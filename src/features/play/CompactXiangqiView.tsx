import type { Player, Position } from '../../core/game/types';
import { cellLabel, type BoardCellViewModel } from './BoardView';

interface CompactXiangqiViewProps {
  readonly cells: readonly BoardCellViewModel[];
  readonly currentPlayer: Player;
  readonly disabled?: boolean;
  readonly rotated?: boolean;
  readonly onPositionPress: (position: Position) => void;
}

function pointName(position: Position): string {
  return `第 ${position.row + 1} 列第 ${position.col + 1} 路`;
}

export function CompactXiangqiView({
  cells,
  currentPlayer,
  disabled = false,
  rotated = false,
  onPositionPress,
}: CompactXiangqiViewProps) {
  const selected = cells.find((cell) => cell.selected);
  const pieces = cells.filter((cell) => (
    cell.pieceClassName?.includes(`xiangqi-piece-${currentPlayer}`)
  ));
  const destinations = cells.filter((cell) => cell.legalDestination);
  const badge = (cell: BoardCellViewModel) => {
    const number = (selected ? destinations : pieces).indexOf(cell) + 1;
    return number ? <b aria-hidden="true" className={`move-badge badge-${number % 4}`}>{number}</b> : null;
  };
  const sideName = currentPlayer === 'first' ? '紅方' : '黑方';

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
            {badge(cell)}
          </button>
        ))}
      </div>

      <section aria-label="手機象棋操作盤" className="compact-xiangqi-controls">
        {selected ? (
          <>
            <div className="compact-xiangqi-heading">
              <strong>選一個亮起來的棋點</strong>
              <button
                className="compact-xiangqi-change"
                disabled={disabled}
                type="button"
                onClick={() => onPositionPress(selected.position)}
              >
                換一枚棋
              </button>
            </div>
            <div className="compact-xiangqi-tray" aria-label="可以到達的象棋落點">
              {destinations.map((cell) => (
                <button
                  aria-label={`移動到${pointName(cell.position)}${cell.captureDestination ? '並吃棋' : ''}`}
                  className={`compact-xiangqi-target compact-xiangqi-destination${cell.captureDestination ? ' is-capture' : ''} ${cell.feedback ?? ''}`}
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true">{cell.captureDestination ? '⚔' : '◎'}</span>
                  {badge(cell)}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <strong>先選一枚{sideName}棋</strong>
            <div className="compact-xiangqi-tray" aria-label={`選擇${sideName}棋子`}>
              {pieces.map((cell) => (
                <button
                  aria-label={`選擇${cell.label?.split('，').slice(1).join('，')}，${pointName(cell.position)}`}
                  className={`compact-xiangqi-target compact-xiangqi-piece${currentPlayer === 'first' ? ' is-red' : ' is-black'}`}
                  data-target-size="48px"
                  disabled={disabled}
                  key={`${cell.position.row}-${cell.position.col}`}
                  type="button"
                  onClick={() => onPositionPress(cell.position)}
                >
                  <span aria-hidden="true">{cell.pieceGlyph}</span>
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
