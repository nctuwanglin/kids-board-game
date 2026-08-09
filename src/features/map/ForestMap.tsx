import { GAME_CATALOG } from '../../app/gameCatalog';
import type { GameId } from '../../core/game/types';

type ForestMapProps = {
  onSelect: (gameId: GameId) => void;
};

export function ForestMap({ onSelect }: ForestMapProps) {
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

      <section className="kingdom-grid" aria-label="五個棋盤王國">
        {GAME_CATALOG.map((game) => (
          <button
            className="kingdom-card"
            key={game.id}
            type="button"
            onClick={() => onSelect(game.id)}
          >
            <span aria-hidden="true" className="kingdom-icon">{game.icon}</span>
            <span className="kingdom-name">{game.name}</span>
            <span className="kingdom-detail">{game.gameName}・{game.guide}嚮導</span>
          </button>
        ))}
      </section>

      <nav className="bottom-nav" aria-label="主要導覽">
        <button type="button">地圖</button>
        <button type="button">圖鑑</button>
        <button type="button">設定</button>
      </nav>
    </main>
  );
}
