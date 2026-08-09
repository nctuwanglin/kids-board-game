import { useState } from 'react';
import type { GameId, GameMode } from '../core/game/types';
import type { NpcDifficulty } from '../core/npc/search';
import type { StorageAdapter } from '../core/storage/store';
import { ForestMap } from '../features/map/ForestMap';
import { GameScreen } from '../features/play/GameScreen';
import { ModePicker } from '../features/play/ModePicker';
import './app.css';

type Screen =
  | { page: 'map' }
  | { page: 'mode'; gameId: GameId }
  | { page: 'play'; gameId: GameId; mode: GameMode; difficulty: NpcDifficulty };

export function App({ storage }: { storage?: StorageAdapter } = {}) {
  const [screen, setScreen] = useState<Screen>({ page: 'map' });

  if (screen.page === 'map') {
    return <ForestMap onSelect={(gameId) => setScreen({ page: 'mode', gameId })} />;
  }

  if (screen.page === 'play') {
    return (
      <GameScreen
        mode={screen.mode}
        npcDifficulty={screen.difficulty}
        storage={storage}
        onExit={() => setScreen({ page: 'map' })}
      />
    );
  }

  const startGame = (mode: GameMode, difficulty: NpcDifficulty) => {
    setScreen({ page: 'play', gameId: screen.gameId, mode, difficulty });
  };
  return (
    <ModePicker
      gameName={screen.gameId === 'reversi' ? '黑白棋' : '森林棋局'}
      onBack={() => setScreen({ page: 'map' })}
      onStart={startGame}
    />
  );
}
