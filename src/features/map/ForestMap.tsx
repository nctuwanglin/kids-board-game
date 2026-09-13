import { GAME_CATALOG } from '../../app/gameCatalog';
import type { GameId } from '../../core/game/types';
import { createDefaultAppData, type AppDataV1 } from '../../core/storage/schema';
import { getCompletedLessons } from '../lessons/progress';
import { LESSONS } from '../lessons/catalog';
import type { PwaNotice } from '../../core/pwa/registration';
import { UpdateBanner } from './UpdateBanner';

type ForestMapProps = {
  onSelect: (gameId: GameId) => void;
  onOpenTreehouse?: () => void;
  onOpenParentArea?: () => void;
  data?: AppDataV1;
  pwaNotice?: PwaNotice;
};

function KingdomSignature({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    case 'morris':
      return <span aria-label="三子棋連線圖案" className="kingdom-signature" role="img">○—○—○</span>;
    case 'grape':
      return <span aria-label="葡萄棋圖案" className="kingdom-signature" role="img">🍇</span>;
    case 'xiangqi':
      return (
        <span aria-label="象棋棋子圖案" className="kingdom-signature kingdom-signature--xiangqi" role="img">
          <span>帥</span><span>兵</span>
        </span>
      );
    case 'chess':
      return <span aria-label="西洋棋棋子圖案" className="kingdom-signature kingdom-signature--chess" role="img">♞ ♜</span>;
    case 'checkers':
      return (
        <span aria-label="跳棋彩色彈珠圖案" className="kingdom-signature kingdom-signature--checkers" role="img">
          <span>●</span><span>●</span><span>●</span>
        </span>
      );
    case 'jungle':
      return <span aria-label="鬥獸棋森林圖案" className="kingdom-signature kingdom-signature--jungle" role="img">🌿 🪨 💧</span>;
    case 'reversi':
      return <span aria-label="黑白棋圓棋圖案" className="kingdom-signature kingdom-signature--reversi" role="img">● ○</span>;
  }
}

export function ForestMap({
  onSelect,
  onOpenTreehouse = () => undefined,
  onOpenParentArea = () => undefined,
  data = createDefaultAppData(),
  pwaNotice,
}: ForestMapProps) {
  return (
    <main className="forest-map" aria-label="琪琪森林地圖">
      <header className="map-header">
        <p className="profile" aria-label="小兔子棋手">
          <span aria-hidden="true">🐰</span>
          小兔子棋手
        </p>
        <h1>琪琪森林</h1>
        <p>選一個王國開始玩棋吧！</p>
      </header>
      <UpdateBanner notice={pwaNotice} onOpen={onOpenParentArea} />

      <button
        className="treehouse-entry"
        data-target-size="48px"
        type="button"
        onClick={onOpenTreehouse}
      >
        <span aria-hidden="true">🐰🏡</span>
        <span><strong>我的樹屋</strong><small>看看故事貼紙</small></span>
      </button>

      <button
        aria-label="家長專區"
        className="parent-entry"
        data-target-size="48px"
        type="button"
        onClick={onOpenParentArea}
      >
        <span aria-hidden="true">📖</span>
        <span><strong>家長專區</strong><small>查看進度與設定</small></span>
      </button>

      <section className="kingdom-grid" aria-label="七個棋盤王國">
        {GAME_CATALOG.map((game) => {
          const lessonCount = LESSONS[game.id].length;
          const completedMilestones = Math.min(lessonCount, getCompletedLessons(data, game.id).length);
          return (
            <button
              className="kingdom-card"
              key={game.id}
              type="button"
              onClick={() => onSelect(game.id)}
            >
              <span aria-hidden="true" className="kingdom-icon">{game.icon}</span>
              <span className="kingdom-content">
                <KingdomSignature gameId={game.id} />
                <span className="kingdom-name">{game.name}</span>
                <span className="kingdom-detail">{game.gameName}・{game.guide}嚮導</span>
                <span
                  aria-label={`${game.gameName}課程進度，完成 ${completedMilestones}／${lessonCount}`}
                  className="kingdom-progress"
                  role="img"
                >
                  {Array.from({ length: lessonCount }, (_, index) => (
                    <span
                      aria-hidden="true"
                      className={`progress-dot${index < completedMilestones ? ' progress-dot--done' : ''}`}
                      key={index}
                    />
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </section>

    </main>
  );
}
