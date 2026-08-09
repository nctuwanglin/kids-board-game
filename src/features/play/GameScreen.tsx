import { useEffect, useState } from 'react';
import { createSession, playMove, undoTurn, type GameSession } from '../../core/game/session';
import type { GameMode } from '../../core/game/types';
import { findNpcMove, type NpcDifficulty } from '../../core/npc/search';
import { loadAppData, saveAppData, type SaveResult, type StorageAdapter } from '../../core/storage/store';
import { LESSONS, type ReversiLesson, type ReversiLessonId } from '../lessons/catalog';
import { evaluateReversi } from '../../games/reversi/evaluate';
import { reversiRules, type ReversiMove, type ReversiState } from '../../games/reversi/rules';
import { BoardView, type BoardCellViewModel } from './BoardView';

export interface GameScreenProps {
  mode: GameMode;
  npcDifficulty: NpcDifficulty;
  initialLesson?: ReversiLessonId;
  storage?: StorageAdapter;
  onExit?: () => void;
}

const VOICE_COPY: Readonly<Record<string, string>> = {
  'lesson.reversi.pieces': '看看棋盤上的黑棋和白棋。',
  'lesson.reversi.moves-4': '拿起一顆白棋，找找看哪裡能把它夾住。',
  'lesson.reversi.mini-6': '找一條長長的線，一次翻過三顆棋。',
  'lesson.reversi.full-8': '輪流夾住棋子，讓棋盤長滿你的顏色。',
};

const volatileValues = new Map<string, string>();
const volatileStorage: StorageAdapter = {
  getItem: (key) => volatileValues.get(key) ?? null,
  setItem: (key, value) => volatileValues.set(key, value),
  removeItem: (key) => volatileValues.delete(key),
};

function browserStorage(): StorageAdapter {
  if (typeof window === 'undefined' || window.location.protocol === 'about:') return volatileStorage;
  try {
    return window.localStorage;
  } catch {
    return volatileStorage;
  }
}

function makeSession(mode: GameMode, lessonId?: ReversiLessonId): GameSession<ReversiState, ReversiMove> {
  const session = createSession(reversiRules, mode);
  const lesson = lessonId ? LESSONS.reversi.find(({ id }) => id === lessonId) : undefined;
  if (!lesson) return session;
  return {
    ...session,
    state: lesson.initialState,
    result: reversiRules.result(lesson.initialState),
  };
}

function savedGameKey(mode: GameMode, lessonId?: ReversiLessonId): string {
  return `reversi:${mode}:${lessonId ?? 'free'}`;
}

function restoreSession(
  mode: GameMode,
  lessonId: ReversiLessonId | undefined,
  storage: StorageAdapter,
): GameSession<ReversiState, ReversiMove> {
  const fallback = makeSession(mode, lessonId);
  const saved = loadAppData(storage).data.savedGames[savedGameKey(mode, lessonId)];
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return fallback;
  const entry = saved as Record<string, unknown>;
  if (entry.mode !== mode || entry.lessonId !== (lessonId ?? null) || !Array.isArray(entry.history)) {
    return fallback;
  }

  try {
    const state = reversiRules.deserialize(entry.state);
    const history = entry.history.map((value) => reversiRules.deserialize(value));
    const expectedBoardSize = lessonId
      ? LESSONS.reversi.find(({ id }) => id === lessonId)?.boardSize ?? state.board.length
      : state.board.length;
    if (
      state.board.length !== expectedBoardSize
      || history.some((historyState) => historyState.board.length !== expectedBoardSize)
    ) {
      return fallback;
    }
    return {
      ...fallback,
      state,
      history,
      result: reversiRules.result(state),
    };
  } catch {
    return fallback;
  }
}

function persistSession(
  storage: StorageAdapter,
  session: GameSession<ReversiState, ReversiMove>,
  mode: GameMode,
  lesson: ReversiLesson | undefined,
  lessonId: ReversiLessonId | undefined,
): SaveResult {
  const data = loadAppData(storage).data;
  if (lesson && lesson.successPredicate(session.state)) {
    const progress = data.progress.reversi ?? { completedLessons: [], hintCount: 0 };
    data.progress.reversi = {
      ...progress,
      completedLessons: progress.completedLessons.includes(lesson.id)
        ? progress.completedLessons
        : [...progress.completedLessons, lesson.id],
    };
  }
  data.savedGames[savedGameKey(mode, lessonId)] = {
    mode,
    lessonId: lessonId ?? null,
    state: reversiRules.serialize(session.state),
    history: session.history.map((state) => reversiRules.serialize(state)),
  };
  return saveAppData(storage, data);
}

function boardCells(
  session: GameSession<ReversiState, ReversiMove>,
  showLegalMoves: boolean,
): readonly BoardCellViewModel[] {
  const legalMoves = showLegalMoves ? reversiRules.legalMoves(session.state) : [];
  return session.state.board.flatMap((row, rowIndex) => [...row].map((cell, colIndex) => ({
    position: { row: rowIndex, col: colIndex },
    piece: cell === 'B' ? 'black' as const : cell === 'W' ? 'white' as const : null,
    selected: session.selected?.row === rowIndex && session.selected.col === colIndex,
    legalDestination: legalMoves.some((move) => move.row === rowIndex && move.col === colIndex),
  })));
}

export function GameScreen({
  mode,
  npcDifficulty,
  initialLesson,
  storage = browserStorage(),
  onExit,
}: GameScreenProps) {
  const lesson = initialLesson
    ? LESSONS.reversi.find(({ id }) => id === initialLesson)
    : undefined;
  const [session, setSession] = useState(() => restoreSession(mode, initialLesson, storage));
  const [showLegalMoves, setShowLegalMoves] = useState(!lesson);
  const [shakeMarker, setShakeMarker] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showHandoff, setShowHandoff] = useState(false);
  const [rotateTwoPlayerBoard] = useState(
    () => loadAppData(storage).data.settings.rotateTwoPlayerBoard,
  );
  const [message, setMessage] = useState(
    lesson ? VOICE_COPY[lesson.voiceKey] : '把棋放到珊瑚色的小果子上。',
  );
  const npcOwnsTurn = mode === 'single'
    && session.result.status === 'playing'
    && reversiRules.currentPlayer(session.state) === 'second';

  const save = (nextSession: GameSession<ReversiState, ReversiMove>) => {
    const result = persistSession(storage, nextSession, mode, lesson, initialLesson);
    if (!result.ok) setMessage(result.message);
  };

  useEffect(() => {
    if (!showHandoff) return undefined;
    const timeout = window.setTimeout(() => setShowHandoff(false), 2_000);
    return () => window.clearTimeout(timeout);
  }, [showHandoff]);

  useEffect(() => {
    if (!npcOwnsTurn || paused) return undefined;
    const timeout = window.setTimeout(() => {
      try {
        const npcMove = findNpcMove(reversiRules, session.state, {
          difficulty: npcDifficulty,
          evaluate: evaluateReversi,
        });
        const result = playMove(session, npcMove);
        if (result.accepted) {
          setSession(result.session);
          setShowLegalMoves(!lesson);
          setMessage('森林夥伴下好囉，換你試試看。');
          save(result.session);
        }
      } catch {
        setMessage('森林夥伴想了一下，請你再試一個珊瑚色果子。');
      }
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [initialLesson, lesson, mode, npcDifficulty, npcOwnsTurn, paused, session, storage]);

  const handleCellPress = (move: ReversiMove) => {
    const result = playMove(session, move);
    if (!result.accepted) {
      setShakeMarker((marker) => marker + 1);
      setMessage('這裡還不能放，看看珊瑚色的小果子。');
      return;
    }
    setShakeMarker(0);
    setSession(result.session);
    if (mode === 'local-two-player') setShowHandoff(true);
    setShowLegalMoves(!lesson);
    setMessage(lesson?.successPredicate(result.session.state)
      ? '你把白棋夾住了！'
      : '換另一位小棋手囉。');
    save(result.session);
  };

  const handleUndo = () => {
    const nextSession = undoTurn(session);
    setSession(nextSession);
    setShakeMarker(0);
    setShowLegalMoves(true);
    setMessage('試著把這顆棋放到亮亮的格子');
    save(nextSession);
  };

  const handleHint = () => {
    setShakeMarker(0);
    setShowLegalMoves(true);
    setMessage('試著把這顆棋放到亮亮的格子');
    const data = loadAppData(storage).data;
    const progress = data.progress.reversi ?? { completedLessons: [], hintCount: 0 };
    data.progress.reversi = { ...progress, hintCount: progress.hintCount + 1 };
    const result = saveAppData(storage, data);
    if (!result.ok) setMessage(result.message);
  };

  const handleRestart = () => {
    const nextSession = makeSession(mode, initialLesson);
    setSession(nextSession);
    setPaused(false);
    setShakeMarker(0);
    setShowLegalMoves(!lesson);
    setMessage(lesson ? VOICE_COPY[lesson.voiceKey] : '把棋放到珊瑚色的小果子上。');
    save(nextSession);
  };

  return (
    <main className="game-screen">
      <header className="game-header">
        <button className="quiet-button" type="button" onClick={onExit}>← 回森林地圖</button>
        <h1>黑白竹谷棋局</h1>
      </header>
      <div className="game-layout">
        <section className="coach-panel" aria-label="小兔子教練">
          <p className="current-player" aria-live="polite">
            {npcOwnsTurn
              ? '森林夥伴正在想'
              : reversiRules.currentPlayer(session.state) === 'first' ? '黑棋輪到你' : '白棋輪到你'}
          </p>
          <p aria-live="polite" className="rabbit-coach">
            <span aria-hidden="true" className="coach-rabbit">🐰</span>
            <span>{message}</span>
          </p>
          {lesson && (
            <button
              className="lesson-piece-control"
              type="button"
              aria-pressed={showLegalMoves}
              disabled={paused || npcOwnsTurn || showHandoff}
              onClick={() => {
                setShowLegalMoves(true);
                setShakeMarker(0);
                setMessage('試著把這顆棋放到亮亮的格子');
              }}
            >
              <span aria-hidden="true" className="disc disc-white" />
              拿起白棋找位置
            </button>
          )}
        </section>
        <section className="board-panel" aria-label="棋盤區">
          <BoardView
            cells={boardCells(session, showLegalMoves)}
            disabled={paused || npcOwnsTurn || showHandoff}
            rotated={mode === 'local-two-player'
              && rotateTwoPlayerBoard
              && reversiRules.currentPlayer(session.state) === 'second'}
            size={session.state.board.length}
            shakeMarker={shakeMarker}
            onCellPress={handleCellPress}
          />
        </section>
      </div>
      <footer className="game-tools">
        <button aria-label="小兔子提示" type="button" disabled={npcOwnsTurn} onClick={handleHint}>
          <span role="img" aria-label="提示燈籠">🏮</span><span>小兔子提示</span>
        </button>
        <button aria-label="悔棋" type="button" disabled={npcOwnsTurn} onClick={handleUndo}>
          <span role="img" aria-label="悔棋腳印">↶</span><span>悔棋</span>
        </button>
        <button aria-label="暫停" type="button" onClick={() => setPaused(true)}>
          <span role="img" aria-label="暫停樹樁">Ⅱ</span><span>暫停</span>
        </button>
      </footer>
      {paused && (
        <section aria-labelledby="pause-title" className="pause-layer" role="dialog" aria-modal="true">
          <div className="pause-card">
            <span aria-hidden="true">🐰</span>
            <h2 id="pause-title">棋局暫停</h2>
            <p>伸伸手、看看遠方，想玩時再回來。</p>
            <button type="button" onClick={() => setPaused(false)}>繼續玩</button>
            <button type="button" onClick={handleRestart}>重新開始</button>
            <button type="button" onClick={onExit}>回森林地圖</button>
          </div>
        </section>
      )}
      {showHandoff && mode === 'local-two-player' && (
        <div className="handoff-overlay" role="status">換你囉</div>
      )}
    </main>
  );
}
