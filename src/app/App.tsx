import { useEffect, useRef, useState } from 'react';
import type { GameId, GameMode } from '../core/game/types';
import type { NpcDifficulty } from '../core/npc/search';
import {
  defaultStorageAdapter,
  loadAppData,
  saveAppData,
  type StorageAdapter,
} from '../core/storage/store';
import { GAME_CATALOG } from './gameCatalog';
import { ForestMap } from '../features/map/ForestMap';
import { GameScreen } from '../features/play/GameScreen';
import { ModePicker } from '../features/play/ModePicker';
import type { GameLessonId } from '../features/lessons/catalog';
import { Treehouse } from '../features/rewards/Treehouse';
import './app.css';

type Screen =
  | { page: 'map' }
  | { page: 'treehouse' }
  | { page: 'mode'; gameId: GameId }
  | {
    page: 'play';
    gameId: 'reversi' | 'jungle' | 'checkers' | 'chess' | 'xiangqi';
    mode: GameMode;
    difficulty: NpcDifficulty;
    lessonId?: GameLessonId;
  };

export function App({ storage }: { storage?: StorageAdapter } = {}) {
  const [screen, setScreen] = useState<Screen>({ page: 'map' });
  const [appStorage] = useState(() => storage ?? defaultStorageAdapter());
  const [initialLoad] = useState(() => loadAppData(appStorage));
  const [appData, setAppData] = useState(initialLoad.data);
  const savedInitialReconciliation = useRef(false);

  useEffect(() => {
    if (!initialLoad.reconciled || savedInitialReconciliation.current) return;
    savedInitialReconciliation.current = true;
    saveAppData(appStorage, initialLoad.data);
  }, [appStorage, initialLoad]);

  if (screen.page === 'map') {
    return (
      <ForestMap
        data={appData}
        onSelect={(gameId) => setScreen({ page: 'mode', gameId })}
        onOpenTreehouse={() => setScreen({ page: 'treehouse' })}
      />
    );
  }

  if (screen.page === 'treehouse') {
    return (
      <Treehouse
        data={appData}
        onBack={() => setScreen({ page: 'map' })}
        onChange={(nextData) => {
          saveAppData(appStorage, nextData);
          setAppData(nextData);
        }}
      />
    );
  }

  if (screen.page === 'play') {
    return (
      <GameScreen
        key={`${screen.gameId}:${screen.mode}:${screen.lessonId ?? 'free'}`}
        gameId={screen.gameId}
        mode={screen.mode}
        npcDifficulty={screen.difficulty}
        initialLesson={screen.lessonId}
        storage={appStorage}
        onExit={() => {
          setAppData(loadAppData(appStorage).data);
          setScreen({ page: 'map' });
        }}
      />
    );
  }

  if (screen.gameId !== 'reversi' && screen.gameId !== 'jungle'
    && screen.gameId !== 'checkers' && screen.gameId !== 'chess'
    && screen.gameId !== 'xiangqi') {
    const kingdom = GAME_CATALOG.find(({ id }) => id === screen.gameId);
    if (!kingdom) return null;
    return (
      <main className="kingdom-arrival">
        <span className="arrival-icon" role="img" aria-label={`${kingdom.name}圖案`}>
          {kingdom.icon}
        </span>
        <p>{kingdom.guide}正在整理棋盤</p>
        <h1>抵達{kingdom.name}</h1>
        <p>這座王國快準備好了，先回森林看看別的地方吧。</p>
        <button type="button" onClick={() => setScreen({ page: 'map' })}>回森林地圖</button>
      </main>
    );
  }

  const playableGameId = screen.gameId;
  const startGame = (
    mode: GameMode,
    difficulty: NpcDifficulty,
    lessonId?: GameLessonId,
  ) => {
    setScreen({ page: 'play', gameId: playableGameId, mode, difficulty, lessonId });
  };
  return (
    <ModePicker
      data={appData}
      gameId={screen.gameId}
      gameName={screen.gameId === 'reversi' ? '黑白棋'
        : screen.gameId === 'jungle' ? '鬥獸棋'
          : screen.gameId === 'chess' ? '西洋棋'
            : screen.gameId === 'xiangqi' ? '象棋' : '跳棋'}
      onBack={() => setScreen({ page: 'map' })}
      onStart={startGame}
    />
  );
}
