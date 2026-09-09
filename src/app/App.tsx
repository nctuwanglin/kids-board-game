import { useEffect, useRef, useState, type ReactNode } from 'react';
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
import {
  registerPwa as defaultPwaRegistrar,
  type PwaNotice,
  type PwaRegistrar,
} from '../core/pwa/registration';
import './app.css';

const OFFLINE_SESSION_KEY = 'qiqi-forest:offline';
const CONNECTIVITY_CHECK_INTERVAL_MS = 2_000;
const CONNECTIVITY_CHECK_TIMEOUT_MS = 5_000;

function hasRememberedOfflineEvent(): boolean {
  try {
    return sessionStorage.getItem(OFFLINE_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function rememberOfflineEvent(offline: boolean): void {
  try {
    if (offline) sessionStorage.setItem(OFFLINE_SESSION_KEY, 'true');
    else sessionStorage.removeItem(OFFLINE_SESSION_KEY);
  } catch {
    // Network status remains usable in memory when session storage is unavailable.
  }
}

type Screen =
  | { page: 'map' }
  | { page: 'treehouse' }
  | { page: 'parent' }
  | { page: 'mode'; gameId: GameId }
  | {
    page: 'play';
    gameId: GameId;
    mode: GameMode;
    difficulty: NpcDifficulty;
    lessonId?: GameLessonId;
  };

export function App({
  storage,
  registerPwa = defaultPwaRegistrar,
}: { storage?: StorageAdapter; registerPwa?: PwaRegistrar } = {}) {
  const [screen, setScreen] = useState<Screen>({ page: 'map' });
  const [appStorage] = useState(() => storage ?? defaultStorageAdapter());
  const [initialLoad] = useState(() => loadAppData(appStorage));
  const [appData, setAppData] = useState(initialLoad.data);
  const [storageWarning, setStorageWarning] = useState(initialLoad.warning);
  const [online, setOnline] = useState(() => (
    navigator.onLine !== false && !hasRememberedOfflineEvent()
  ));
  const [connectivityCheck, setConnectivityCheck] = useState(0);
  const [pwaNotice, setPwaNotice] = useState<PwaNotice>();
  const savedInitialReconciliation = useRef(false);

  useEffect(() => {
    const goOnline = () => {
      rememberOfflineEvent(false);
      setOnline(true);
      setConnectivityCheck((current) => current + 1);
    };
    const goOffline = () => {
      rememberOfflineEvent(true);
      setOnline(false);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (navigator.onLine === false) return undefined;
    let active = true;
    let inFlight = false;
    let controller: AbortController | undefined;
    let retryTimer: number | undefined;
    const retryConnectivityCheck = () => {
      retryTimer = window.setTimeout(() => {
        if (active) setConnectivityCheck((current) => current + 1);
      }, CONNECTIVITY_CHECK_INTERVAL_MS);
    };
    const checkConnectivity = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      const requestController = new AbortController();
      controller = requestController;
      const timeout = window.setTimeout(
        () => requestController.abort(),
        CONNECTIVITY_CHECK_TIMEOUT_MS,
      );
      try {
        const response = await fetch(`/manifest.webmanifest?online-check=${Date.now()}`, {
          cache: 'no-store',
          signal: requestController.signal,
        });
        if (active && response.ok) {
          rememberOfflineEvent(false);
          setOnline(true);
        } else if (active) {
          retryConnectivityCheck();
        }
      } catch {
        if (active) {
          if (!requestController.signal.aborted) {
            rememberOfflineEvent(true);
            setOnline(false);
          }
          retryConnectivityCheck();
        }
      } finally {
        window.clearTimeout(timeout);
        if (controller === requestController) controller = undefined;
        inFlight = false;
      }
    };
    void checkConnectivity();
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [connectivityCheck]);

  useEffect(() => registerPwa({
    onUpdateReady: (update) => setPwaNotice({
      kind: 'update-ready',
      onUpdate: (() => {
        let requested = false;
        return () => {
          if (requested) return;
          requested = true;
          void update()
            .catch(() => setPwaNotice({
              kind: 'error',
              onDismiss: () => setPwaNotice(undefined),
            }));
        };
      })(),
      onDismiss: () => setPwaNotice(undefined),
    }),
    onOfflineReady: () => setPwaNotice({
      kind: 'offline-ready',
      onDismiss: () => setPwaNotice(undefined),
    }),
    onError: () => setPwaNotice({
      kind: 'error',
      onDismiss: () => setPwaNotice(undefined),
    }),
    onUpdatePrepared: () => setPwaNotice({
      kind: 'update-prepared',
      onDismiss: () => setPwaNotice(undefined),
    }),
  }), [registerPwa]);

  const withNetworkStatus = (content: ReactNode) => (
    <>
      {!online && (
        <p aria-live="polite" className="offline-status" role="status">
          目前沒有網路，已下載的遊戲仍可繼續玩。
        </p>
      )}
      {content}
    </>
  );

  useEffect(() => {
    if (!initialLoad.reconciled || savedInitialReconciliation.current) return;
    savedInitialReconciliation.current = true;
    const result = saveAppData(appStorage, initialLoad.data);
    if (!result.ok) setStorageWarning('storage-unavailable');
  }, [appStorage, initialLoad]);

  if (screen.page === 'map') {
    return withNetworkStatus(
      <ForestMap
        data={appData}
        onSelect={(gameId) => setScreen({ page: 'mode', gameId })}
        onOpenTreehouse={() => setScreen({ page: 'treehouse' })}
        onOpenParentArea={() => setScreen({ page: 'parent' })}
      />,
    );
  }

  if (screen.page === 'parent') {
    return withNetworkStatus(
      <ParentArea
        data={appData}
        initialWarning={storageWarning}
        pwaNotice={pwaNotice}
        storage={appStorage}
        onBack={() => setScreen({ page: 'map' })}
        onChange={setAppData}
        onStorageAvailable={() => setStorageWarning((current) => (
          current === 'storage-unavailable' ? undefined : current
        ))}
        onStorageUnavailable={() => setStorageWarning('storage-unavailable')}
        onReset={(nextData) => {
          setAppData(nextData);
          setStorageWarning(undefined);
          setScreen({ page: 'map' });
        }}
      />,
    );
  }

  if (screen.page === 'treehouse') {
    return withNetworkStatus(
      <Treehouse
        data={appData}
        onBack={() => setScreen({ page: 'map' })}
        onChange={(nextData) => {
          const result = saveAppData(appStorage, nextData);
          if (!result.ok) setStorageWarning('storage-unavailable');
          setAppData(nextData);
        }}
      />,
    );
  }

  if (screen.page === 'play') {
    return withNetworkStatus(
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
          setScreen({ page: 'map' });
        }}
      />,
    );
  }

  if (screen.gameId !== 'reversi' && screen.gameId !== 'jungle'
    && screen.gameId !== 'checkers' && screen.gameId !== 'chess'
    && screen.gameId !== 'xiangqi' && screen.gameId !== 'grape' && screen.gameId !== 'morris') {
    const kingdom = GAME_CATALOG.find(({ id }) => id === screen.gameId);
    if (!kingdom) return withNetworkStatus(null);
    return withNetworkStatus(
      <main className="kingdom-arrival">
        <span className="arrival-icon" role="img" aria-label={`${kingdom.name}圖案`}>
          {kingdom.icon}
        </span>
        <p>{kingdom.guide}正在整理棋盤</p>
        <h1>抵達{kingdom.name}</h1>
        <p>這座王國快準備好了，先回森林看看別的地方吧。</p>
        <button type="button" onClick={() => setScreen({ page: 'map' })}>回森林地圖</button>
      </main>,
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
  return withNetworkStatus(
    <ModePicker
      data={appData}
      gameId={screen.gameId}
      gameName={screen.gameId === 'morris' ? '三子棋' : screen.gameId === 'grape' ? '葡萄棋' : screen.gameId === 'reversi' ? '黑白棋'
        : screen.gameId === 'jungle' ? '鬥獸棋'
          : screen.gameId === 'chess' ? '西洋棋'
            : screen.gameId === 'xiangqi' ? '象棋' : '跳棋'}
      onBack={() => setScreen({ page: 'map' })}
      onStart={startGame}
    />,
  );
}
