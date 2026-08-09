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
import { ParentArea } from '../features/parents/ParentArea';
import './app.css';

type Screen =
  | { page: 'map' }
  | { page: 'treehouse' }
  | { page: 'parent' }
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
  const [storageWarning, setStorageWarning] = useState(initialLoad.warning);
  const savedInitialReconciliation = useRef(false);

  useEffect(() => {
    if (!initialLoad.reconciled || savedInitialReconciliation.current) return;
    savedInitialReconciliation.current = true;
    const result = saveAppData(appStorage, initialLoad.data);
    if (!result.ok) setStorageWarning('storage-unavailable');
  }, [appStorage, initialLoad]);

  if (screen.page === 'map') {
    return (
      <ForestMap
        data={appData}
        onSelect={(gameId) => setScreen({ page: 'mode', gameId })}
        onOpenTreehouse={() => setScreen({ page: 'treehouse' })}
        onOpenParentArea={() => setScreen({ page: 'parent' })}
      />
    );
  }

  if (screen.page === 'parent') {
    return (
      <ParentArea
        data={appData}
        initialWarning={storageWarning}
        storage={appStorage}
        onBack={() => setScreen({ page: 'map' })}
        onChange={setAppData}
        onStorageUnavailable={() => setStorageWarning('storage-unavailable')}
        onReset={(nextData) => {
          setAppData(nextData);
          setStorageWarning(undefined);
          setScreen({ page: 'map' });
        }}
      />
    );
  }

  if (screen.page === 'treehouse') {
    return (
      <Treehouse
        data={appData}
        onBack={() => setScreen({ page: 'map' })}
        onChange={(nextData) => {
          const result = saveAppData(appStorage, nextData);
          if (!result.ok) setStorageWarning('storage-unavailable');
          setAppData(nextData);
        }}
      />
    );
  }

  if (screen.page === 'play') {
    return (
      <GameScreen
        key={`${screen.gameId}:${screen.mode}:${screen.lessonId ?? 'free'}`}
        data={appData}
        gameId={screen.gameId}
        mode={screen.mode}
        npcDifficulty={screen.difficulty}
        initialLesson={screen.lessonId}
        settings={appData.settings}
        storage={appStorage}
        onStorageUnavailable={() => setStorageWarning('storage-unavailable')}
        onDataChange={setAppData}
        onExit={() => {
          const nextLoad = loadAppData(appStorage);
          if (storageWarning !== 'storage-unavailable' || nextLoad.warning) {
            setAppData(nextLoad.data);
          }
          if (nextLoad.warning) setStorageWarning(nextLoad.warning);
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
