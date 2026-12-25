import { useEffect, useRef, useState } from 'react';
import {
  createSession,
  playMove,
  selectPosition,
  undoTurn,
  type GameSession,
} from '../../core/game/session';
import type { GameId, GameMode, Position } from '../../core/game/types';
import { MorrisStatus } from './MorrisStatus';
import {
  appendGameSummary,
  applyDifficultyRecommendation,
  currentDifficulty,
} from '../../core/npc/difficulty';
import type { NpcDifficulty } from '../../core/npc/search';
import { startNpcRequest } from '../../core/npc/client';
import type { AppDataV1, GameSummary } from '../../core/storage/schema';
import {
  defaultStorageAdapter,
  loadAppData,
  saveAppData,
  type LoadResult,
  type SaveResult,
  type StorageAdapter,
} from '../../core/storage/store';
import type { GameLessonId } from '../lessons/catalog';
import { completeLesson } from '../lessons/progress';
import {
  earnedRewards,
  reconcileRewards,
  rewardById,
  type RewardEvent,
} from '../rewards/rewards';
import { BoardView } from './BoardView';
import { GrapeBoard } from './GrapeBoard';
import { grapeRules, type GrapeMove } from '../../games/grape/rules';
import { CompactCheckersView } from './CompactCheckersView';
import { CompactChessView } from './CompactChessView';
import { CompactXiangqiView } from './CompactXiangqiView';
import { gameAdapterFor, type GameAdapter, type PlayLesson } from './gameAdapters';
import {
  positionToSquare,
  squareToPosition,
  type ChessPromotion,
} from '../../games/chess/rules';
import type { Square } from 'chess.js';
import { playMoveSfx, playSelectSfx, playIllegalSfx, playWinSfx, cancelPrompt, PROMPT_COPY, playPrompt, coachPrompt, type PromptKey } from '../../core/audio/audio';
import { RestReminder } from './RestReminder';

export interface GameScreenProps {
  startedByUser?: boolean;
  gameId?: GameId;
  mode: GameMode;
  npcDifficulty: NpcDifficulty;
  initialLesson?: GameLessonId;
  data?: AppDataV1;
  storage?: StorageAdapter;
  settings?: AppDataV1['settings'];
  onExit?: () => void;
  onDataChange?: (data: AppDataV1) => void;
  onStorageUnavailable?: () => void;
  now?: () => number;
}

function useViewportAtMost(maxWidth: number): boolean {
  const query = `(max-width: ${maxWidth}px)`;
  const readMatch = () => {
    if (typeof window === 'undefined') return false;
    return typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : window.innerWidth <= maxWidth;
  };
  const [matches, setMatches] = useState(readMatch);

  useEffect(() => {
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(query) : undefined;
    const update = () => setMatches(media ? media.matches : window.innerWidth <= maxWidth);
    media?.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    update();
    return () => {
      media?.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, [maxWidth, query]);

  return matches;
}

let fallbackSessionSequence = 0;

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackSessionSequence += 1;
  return `session-${Date.now()}-${fallbackSessionSequence}`;
}

function lessonFor(adapter: GameAdapter, lessonId?: GameLessonId): PlayLesson | undefined {
  return lessonId ? adapter.lessons.find(({ id }) => id === lessonId) : undefined;
}

interface CompletedMove {
  readonly beforeState: unknown;
  readonly move: unknown;
  readonly afterState: unknown;
}

interface PendingPromotion {
  readonly from: Square;
  readonly to: Square;
  readonly moves: readonly unknown[];
}

interface RestoredGame {
  readonly session: GameSession<unknown, unknown>;
  readonly pendingPromotion: PendingPromotion | null;
  readonly sessionId: string;
  readonly difficulty: NpcDifficulty;
  readonly hintCount: number;
}

const PROMOTION_CHOICES: readonly {
  readonly promotion: ChessPromotion;
  readonly label: string;
  readonly glyph: string;
}[] = [
  { promotion: 'q', label: '升變成皇后', glyph: '♕' },
  { promotion: 'r', label: '升變成城堡', glyph: '♖' },
  { promotion: 'b', label: '升變成主教', glyph: '♗' },
  { promotion: 'n', label: '升變成騎士', glyph: '♘' },
];
const SINGLE_HUMAN_PLAYER = 'first' as const;

function lessonSucceeded(
  lesson: PlayLesson,
  state: unknown,
  completedMove?: CompletedMove,
): boolean {
  if (lesson.successMovePredicate) {
    return completedMove !== undefined && lesson.successMovePredicate(
      completedMove.beforeState,
      completedMove.move,
      completedMove.afterState,
    );
  }
  return lesson.successPredicate(state);
}

/** In a lesson, a hint teaches that lesson: offer a move that completes it when only some moves do. */
function lessonHintMove(adapter: GameAdapter, lesson: PlayLesson | undefined, state: unknown): unknown {
  if (!lesson) return undefined;
  const moves = adapter.rules.legalMoves(state);
  const completing = moves.filter((move) => {
    const afterState = adapter.rules.applyMove(state, move);
    return lessonSucceeded(lesson, afterState, { beforeState: state, move, afterState });
  });
  return completing.length < moves.length ? completing[0] : undefined;
}

function makeSession(
  adapter: GameAdapter,
  mode: GameMode,
  lessonId?: GameLessonId,
): GameSession<unknown, unknown> {
  const session = createSession(adapter.rules, mode);
  const lesson = lessonFor(adapter, lessonId);
  if (!lesson) return session;
  return {
    ...session,
    state: adapter.rules.deserialize(adapter.rules.serialize(lesson.initialState)),
    result: adapter.rules.result(lesson.initialState),
  };
}

function savedGameKey(adapter: GameAdapter, mode: GameMode, lessonId?: GameLessonId): string {
  return `${adapter.id}:${mode}:${lessonId ?? 'free'}`;
}

function freeMessageFor(adapter: GameAdapter, player: ReturnType<GameAdapter['rules']['currentPlayer']>): string {
  return adapter.freeMessageForPlayer?.(player) ?? adapter.freeMessage;
}

function legalMessageFor(adapter: GameAdapter, player: ReturnType<GameAdapter['rules']['currentPlayer']>): string {
  return adapter.legalMessageForPlayer?.(player) ?? adapter.legalMessage;
}

function legalPromptFor(
  adapter: GameAdapter,
  player: ReturnType<GameAdapter['rules']['currentPlayer']>,
): PromptKey {
  if (adapter.id === 'grape') return 'grape-legal';
  if (adapter.id === 'morris') return 'morris-legal';
  if (adapter.id === 'jungle') return 'jungle-legal';
  if (adapter.id === 'checkers') return player === 'first'
    ? 'checkers-red-legal' : 'checkers-blue-legal';
  if (adapter.id === 'chess') return player === 'first'
    ? 'chess-white-legal' : 'chess-black-legal';
  if (adapter.id === 'xiangqi') return player === 'first'
    ? 'xiangqi-red-legal' : 'xiangqi-black-legal';
  return 'try-highlight';
}

function illegalPromptFor(adapter: GameAdapter): PromptKey {
  if (adapter.id === 'grape') return 'grape-illegal';
  if (adapter.id === 'morris') return 'morris-illegal';
  if (adapter.id === 'jungle') return 'jungle-illegal';
  if (adapter.id === 'checkers') return 'checkers-illegal';
  if (adapter.id === 'chess') return 'chess-illegal';
  if (adapter.id === 'xiangqi') return 'xiangqi-illegal';
  return 'illegal-move';
}

function isSquare(value: unknown): value is Square {
  return typeof value === 'string' && /^[a-h][1-8]$/.test(value);
}

function restorePendingPromotion(
  adapter: GameAdapter,
  state: unknown,
  mode: GameMode,
  value: unknown,
): PendingPromotion | null {
  if (adapter.id !== 'chess' || typeof value !== 'object' || value === null || Array.isArray(value)
    || !adapter.moveCandidatesAt || !adapter.promotionForMove) return null;
  const pending = value as Record<string, unknown>;
  if (!isSquare(pending.from) || !isSquare(pending.to)) return null;

  const from = squareToPosition(pending.from);
  const to = squareToPosition(pending.to);
  const currentPlayer = adapter.rules.currentPlayer(state);
  if (mode === 'single' && currentPlayer !== SINGLE_HUMAN_PLAYER) return null;
  if (adapter.rules.playerAt(state, from) !== currentPlayer) return null;
  const moves = adapter.moveCandidatesAt(state, from, to);
  const promotions = moves.map((move) => adapter.promotionForMove?.(move));
  if (moves.length !== PROMOTION_CHOICES.length
    || PROMOTION_CHOICES.some(({ promotion }) => !promotions.includes(promotion))) return null;
  return { from: pending.from, to: pending.to, moves };
}

function restoreGame(
  adapter: GameAdapter,
  mode: GameMode,
  lessonId: GameLessonId | undefined,
  storage: StorageAdapter,
  openingDifficulty: NpcDifficulty,
  sourceData?: AppDataV1,
): RestoredGame {
  const fallback = makeSession(adapter, mode, lessonId);
  const saved = (sourceData ?? loadAppData(storage).data)
    .savedGames[savedGameKey(adapter, mode, lessonId)];
  const fallbackGame = {
    session: fallback,
    pendingPromotion: null,
    sessionId: createSessionId(),
    difficulty: openingDifficulty,
    hintCount: 0,
  };
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return fallbackGame;
  const entry = saved as Record<string, unknown>;
  if (entry.mode !== mode || entry.lessonId !== (lessonId ?? null) || !Array.isArray(entry.history)) {
    return fallbackGame;
  }

  try {
    const lesson = lessonFor(adapter, lessonId);
    const state = adapter.rules.deserialize(entry.state);
    const history = entry.history.map((value) => adapter.rules.deserialize(value));
    if (!adapter.stateFitsLesson(state, lesson)
      || history.some((historyState) => !adapter.stateFitsLesson(historyState, lesson))) {
      return fallbackGame;
    }
    const pendingPromotion = restorePendingPromotion(adapter, state, mode, entry.pendingPromotion);
    const session = {
      ...fallback,
      state,
      history,
      result: adapter.rules.result(state),
      selected: pendingPromotion ? squareToPosition(pendingPromotion.from) : null,
    };
    return {
      session,
      pendingPromotion,
      sessionId: typeof entry.sessionId === 'string' ? entry.sessionId : createSessionId(),
      difficulty: isNpcDifficulty(entry.difficulty) ? entry.difficulty : openingDifficulty,
      hintCount: isHintCount(entry.hintCount) ? entry.hintCount : 0,
    };
  } catch {
    return fallbackGame;
  }
}

function isNpcDifficulty(value: unknown): value is NpcDifficulty {
  return value === 'practice' || value === 'thinking' || value === 'expert';
}

function isHintCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function summaryResult(session: GameSession<unknown, unknown>): GameSummary['result'] {
  if (session.result.status === 'draw') return 'draw';
  return session.result.winner === SINGLE_HUMAN_PLAYER ? 'win' : 'loss';
}

function persistSession(
  adapter: GameAdapter,
  storage: StorageAdapter,
  session: GameSession<unknown, unknown>,
  mode: GameMode,
  lesson: PlayLesson | undefined,
  lessonId: GameLessonId | undefined,
  sessionId: string,
  difficulty: NpcDifficulty,
  hintCount: number,
  completedAt: number,
  completedMove?: CompletedMove,
  pendingPromotion?: PendingPromotion | null,
  sourceData?: AppDataV1,
  independentMove = false,
): SaveResult & { newRewardIds: string[]; data: AppDataV1 } {
  let data = reconcileRewards(sourceData ?? loadAppData(storage).data);
  const newRewardIds: string[] = [];
  const award = (event: RewardEvent) => {
    const unlocked = earnedRewards(event, data.rewards.unlocked);
    if (unlocked === data.rewards.unlocked) return;
    const rewardId = unlocked[unlocked.length - 1];
    if (rewardId) newRewardIds.push(rewardId);
    data = { ...data, rewards: { ...data.rewards, unlocked } };
  };
  if (lesson && lessonSucceeded(lesson, session.state, completedMove)) {
    const completedData = completeLesson(data, lesson.id);
    if (completedData !== data) {
      data = completedData;
      award({ type: 'lesson-complete', lessonId: lesson.id });
      if (data.progress[adapter.id]?.completedLessons.length === adapter.lessons.length) {
        award({ type: 'kingdom-complete', gameId: adapter.id });
      }
    }
  }
  if (!lesson && independentMove) {
    award({ type: 'first-independent-move' });
  }
  data = {
    ...data,
    savedGames: {
      ...data.savedGames,
      [savedGameKey(adapter, mode, lessonId)]: {
        mode,
        lessonId: lessonId ?? null,
        sessionId,
        difficulty,
        hintCount,
        state: adapter.rules.serialize(session.state),
        history: session.history.map((state) => adapter.rules.serialize(state)),
        ...(adapter.id === 'chess' && pendingPromotion
          ? { pendingPromotion: { from: pendingPromotion.from, to: pendingPromotion.to } }
          : {}),
      },
    },
  };
  if (session.result.status !== 'playing') {
    const summary: GameSummary = {
      id: `game-summary:${sessionId}`,
      gameId: adapter.id,
      mode,
      activity: lessonId ? { type: 'lesson', lessonId } : { type: 'free' },
      result: summaryResult(session),
      hints: hintCount,
      difficulty,
      completedAt,
    };
    data = appendGameSummary(data, summary);
    data = applyDifficultyRecommendation(data, adapter.id, summary.id);
    award({ type: 'first-completed-game' });
  }
  return { ...saveAppData(storage, data), newRewardIds, data };
}

export function GameScreen({
  startedByUser = false,
  gameId = 'reversi',
  mode,
  npcDifficulty,
  initialLesson,
  data: appData,
  storage = defaultStorageAdapter(),
  settings,
  onExit,
  onDataChange,
  onStorageUnavailable,
  now = Date.now,
}: GameScreenProps) {
  const adapter = gameAdapterFor(gameId);
  const lesson = lessonFor(adapter, initialLesson);
  const [openingLoad] = useState((): LoadResult => (
    appData === undefined ? loadAppData(storage) : { data: appData }
  ));
  const [openingData] = useState(() => openingLoad.data);
  const [restoredGame] = useState(() => restoreGame(
    adapter, mode, initialLesson, storage, npcDifficulty, openingData,
  ));
  const appDataRef = useRef(openingData);
  const [session, setSession] = useState(restoredGame.session);
  const [sessionId, setSessionId] = useState(restoredGame.sessionId);
  const [sessionDifficulty, setSessionDifficulty] = useState(restoredGame.difficulty);
  const [sessionHintCount, setSessionHintCount] = useState(restoredGame.hintCount);
  const [showLegalMoves, setShowLegalMoves] = useState(!lesson);
  const [shakeMarker, setShakeMarker] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showHandoff, setShowHandoff] = useState(false);
  const viewportTooNarrowForJungle = useViewportAtMost(335);
  const jungleTooNarrow = gameId === 'jungle' && viewportTooNarrowForJungle;
  const [largeHoles, setLargeHoles] = useState(false);
  const [compactCheckers, setCompactCheckers] = useState(
    () => gameId === 'checkers' && typeof window !== 'undefined' && window.innerWidth < 624,
  );
  const [compactChess, setCompactChess] = useState(
    () => gameId === 'chess' && typeof window !== 'undefined' && window.innerWidth < 390,
  );
  const [compactXiangqi, setCompactXiangqi] = useState(
    () => gameId === 'xiangqi' && typeof window !== 'undefined' && window.innerWidth < 438,
  );
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(
    restoredGame.pendingPromotion,
  );
  const [rotateTwoPlayerBoard] = useState(
    () => (settings ?? openingData.settings).rotateTwoPlayerBoard,
  );
  const [moveHintsEnabled] = useState(() => (settings ?? openingData.settings).moveHints);
  const [message, setMessage] = useState(
    restoredGame.pendingPromotion
      ? '小兵抵達城堡頂端！請選一位新夥伴。'
      : adapter.statusMessage?.(restoredGame.session.state)
        ?? (lesson
          ? adapter.lessonVoice[lesson.voiceKey]
          : freeMessageFor(adapter, adapter.rules.currentPlayer(session.state))),
  );
  const [audioPrompt, setAudioPrompt] = useState<{ key: PromptKey; sequence: number } | null>(null);
  const [rewardFeedback, setRewardFeedback] = useState<string[]>([]);
  const [npcError, setNpcError] = useState<string | null>(null);
  const [npcAttempt, setNpcAttempt] = useState(0);
  const cancelNpcRef = useRef<() => void>(() => undefined);
  const savedInitialReconciliation = useRef(false);
  const userInteractedRef = useRef(startedByUser);
  const currentSettings = settings ?? openingData.settings;
  const currentPlayer = adapter.rules.currentPlayer(session.state);
  const npcOwnsTurn = mode === 'single'
    && session.result.status === 'playing'
    && currentPlayer === 'second';
  const gameFinished = session.result.status !== 'playing';
  const partnerWon = mode === 'single' && session.result.winner === 'second';
  const boardRotated = mode === 'local-two-player'
    && rotateTwoPlayerBoard
    && currentPlayer === 'second';

  const announcePrompt = (key: PromptKey) => {
    setMessage(PROMPT_COPY[key]);
    setAudioPrompt((current) => ({ key, sequence: (current?.sequence ?? 0) + 1 }));
  };

  useEffect(() => {
    const allowAudio = () => { userInteractedRef.current = true; };
    window.addEventListener('pointerdown', allowAudio, true);
    window.addEventListener('keydown', allowAudio, true);
    return () => {
      window.removeEventListener('pointerdown', allowAudio, true);
      window.removeEventListener('keydown', allowAudio, true);
    };
  }, []);

  const { sound, voice } = currentSettings;
  const openingMessage = useRef(message);
  const openingKey = useRef(legalPromptFor(adapter, currentPlayer));
  const opened = useRef(false);
  useEffect(() => {
    if (!sound || !voice || paused || gameFinished) {
      cancelPrompt();
      setAudioPrompt(null);
      return;
    }
    if (audioPrompt) {
      coachPrompt(audioPrompt.key, { enabled: true, userInteracted: userInteractedRef.current });
    } else if (startedByUser && !opened.current) {
      opened.current = true;
      coachPrompt(openingKey.current, { enabled: true, copy: openingMessage.current, userInteracted: true });
    }
  }, [audioPrompt, sound, voice, startedByUser, paused, gameFinished]);

  useEffect(() => () => cancelPrompt(), []);

  useEffect(() => {
    if (!openingLoad.reconciled || savedInitialReconciliation.current) return;
    savedInitialReconciliation.current = true;
    const result = saveAppData(storage, openingLoad.data);
    if (!result.ok) onStorageUnavailable?.();
  }, [onStorageUnavailable, openingLoad, storage]);

  useEffect(() => {
    if (gameId !== 'checkers') return undefined;
    const updateWidth = () => setCompactCheckers(window.innerWidth < 624);
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [gameId]);

  useEffect(() => {
    if (gameId !== 'chess') return undefined;
    const updateWidth = () => setCompactChess(window.innerWidth < 390);
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [gameId]);

  useEffect(() => {
    if (gameId !== 'xiangqi') return undefined;
    const updateWidth = () => setCompactXiangqi(window.innerWidth < 438);
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [gameId]);

  const save = (
    nextSession: GameSession<unknown, unknown>,
    completedMove?: CompletedMove,
    nextPendingPromotion: PendingPromotion | null = null,
    metadata?: {
      sessionId?: string;
      difficulty?: NpcDifficulty;
      hintCount?: number;
      sourceData?: AppDataV1;
      independentMove?: boolean;
    },
  ) => {
    const result = persistSession(
      adapter, storage, nextSession, mode, lesson, initialLesson,
      metadata?.sessionId ?? sessionId,
      metadata?.difficulty ?? sessionDifficulty,
      metadata?.hintCount ?? sessionHintCount,
      now(),
      completedMove,
      nextPendingPromotion,
      metadata?.sourceData ?? appDataRef.current,
      metadata?.independentMove ?? false,
    );
    appDataRef.current = result.data;
    onDataChange?.(result.data);
    if (!result.ok) {
      setMessage(result.message);
      onStorageUnavailable?.();
    }
    if (result.newRewardIds.length > 0 || (completedMove && nextSession.result.winner
      && (mode === 'local-two-player' || nextSession.result.winner === 'first'))) {
      playWinSfx(sound);
    } else if (completedMove) {
      playMoveSfx(sound);
    }
    if (result.newRewardIds.length > 0) {
      setRewardFeedback(result.newRewardIds.flatMap((id) => {
        const reward = rewardById(id);
        return reward ? [reward.name] : [];
      }));
    }
  };

  useEffect(() => {
    if (session.result.status !== 'playing') save(session, undefined, pendingPromotion);
  }, [session.result.status]);

  const handleExit = () => {
    cancelNpcRef.current();
    setPendingPromotion(null);
    save(session);
    onExit?.();
  };

  useEffect(() => {
    if (!showHandoff) return undefined;
    const timeout = window.setTimeout(() => setShowHandoff(false), 2_000);
    return () => window.clearTimeout(timeout);
  }, [showHandoff]);

  useEffect(() => {
    setNpcError(null);
    if (!npcOwnsTurn || paused || pendingPromotion) return undefined;
    let active = true;
    let task: ReturnType<typeof startNpcRequest> | undefined;
    const timeout = window.setTimeout(async () => {
      try {
        task = startNpcRequest({
          gameId: adapter.id,
          state: adapter.rules.serialize(session.state),
          difficulty: sessionDifficulty,
        });
        const npcMove = await task.result;
        if (!active) return;
        const result = playMove(session, npcMove);
        if (!result.accepted) throw new Error('NPC 回應不是合法落子');
        if (result.accepted) {
          const completedMove = {
            beforeState: session.state,
            move: npcMove,
            afterState: result.session.state,
          };
          setSession(result.session);
          setShowLegalMoves(!lesson);
          announcePrompt('npc-done');
          save(result.session, completedMove);
        }
      } catch (error) {
        if (!active) return;
        const detail = error instanceof Error ? error.message : '';
        setNpcError('森林夥伴暫時想不出來，請再試一次。'
          + (detail.includes('支援背景運算') ? detail : ''));
      }
    }, 250);
    const cancel = () => {
      active = false;
      window.clearTimeout(timeout);
      task?.cancel();
    };
    cancelNpcRef.current = cancel;
    return () => {
      cancel();
      if (cancelNpcRef.current === cancel) cancelNpcRef.current = () => undefined;
    };
  }, [
    adapter, initialLesson, lesson, mode, sessionDifficulty, npcOwnsTurn,
    paused, pendingPromotion, session, storage, npcAttempt,
  ]);

  const [illegalCell, setIllegalCell] = useState<Position | null>(null);
  const [hinting, setHinting] = useState(false);
  const [suggestion, setSuggestion] = useState<{ state: unknown; move: unknown } | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const hintTask = useRef<ReturnType<typeof startNpcRequest> | null>(null);
  const cancelHint = () => {
    hintTask.current?.cancel();
    hintTask.current = null;
  };
  // A suggestion only fits the position it was worked out for.
  useEffect(() => cancelHint, [session.state]);
  const rejectMove = () => {
    playIllegalSfx(sound);
    setShowLegalMoves(true);
    if (!session.selected) {
      const source = adapter.hintPosition?.(session.state);
      if (source) setSession({ ...session, selected: source });
    }
    setShakeMarker((marker) => marker + 1);
    announcePrompt(illegalPromptFor(adapter));
  };

  const completeMove = (move: unknown) => {
    if (gameFinished || paused || npcOwnsTurn || showHandoff) return;
    const result = playMove(session, move);
    if (!result.accepted) {
      rejectMove();
      return;
    }
    setPendingPromotion(null);
    setHinting(false);
    setShakeMarker(0);
    const completedMove = {
      beforeState: session.state,
      move,
      afterState: result.session.state,
    };
    setSession(result.session);
    if (mode === 'local-two-player' && result.session.result.status === 'playing') {
      setShowHandoff(true);
    } else {
      setShowHandoff(false);
    }
    setShowLegalMoves(!lesson);
    const statusMessage = adapter.statusMessage?.(result.session.state);
    const nextMessage = lesson && lessonSucceeded(lesson, result.session.state, completedMove)
      ? adapter.id === 'reversi' ? '你把白棋夾住了！' : '你完成這一關了！'
      : statusMessage;
    if (nextMessage) setMessage(nextMessage);
    else announcePrompt('other-turn');
    save(result.session, completedMove, null, { independentMove: !lesson });
  };

  const handleCellPress = (position: Position) => {
    if (gameFinished || jungleTooNarrow || pendingPromotion || paused || npcOwnsTurn || showHandoff) return;
    setIllegalCell(position);
    cancelHint();
    setHinting(false);
    if (adapter.requiresSelection
      && (adapter.canSelect?.(session.state) ?? true)
      && adapter.rules.playerAt(session.state, position) === currentPlayer) {
      playSelectSfx(sound);
      const nextSession = selectPosition(session, position);
      setSession(nextSession);
      setShowLegalMoves(nextSession.selected !== null);
      setShakeMarker(0);
      if (nextSession.selected) announcePrompt(legalPromptFor(adapter, currentPlayer));
      else setMessage(freeMessageFor(adapter, currentPlayer));
      return;
    }

    const candidates = adapter.moveCandidatesAt?.(session.state, session.selected, position)
      ?? [adapter.moveAt(session.state, session.selected, position)]
        .filter((move) => move !== undefined);
    if (candidates.length === 0) {
      rejectMove();
      return;
    }
    if (candidates.length > 1 && adapter.promotionForMove
      && candidates.every((move) => adapter.promotionForMove?.(move) !== undefined)) {
      const from = session.selected ? positionToSquare(session.selected) : undefined;
      const to = positionToSquare(position);
      if (!from || !to) {
        rejectMove();
        return;
      }
      const nextPendingPromotion = { from, to, moves: candidates };
      setPendingPromotion(nextPendingPromotion);
      setMessage('小兵抵達城堡頂端！請選一位新夥伴。');
      save(session, undefined, nextPendingPromotion);
      return;
    }
    completeMove(candidates[0]);
  };

  const handleUndo = () => {
    if (session.result.status !== 'playing') return;
    const nextSession = undoTurn(session);
    setSession(nextSession);
    setHinting(false);
    setShakeMarker(0);
    setPendingPromotion(null);
    setShowLegalMoves(true);
    setMessage(legalMessageFor(adapter, adapter.rules.currentPlayer(nextSession.state)));
    save(nextSession);
  };

  const showHint = (move?: unknown) => {
    const positions = move === undefined ? undefined : adapter.movePositions?.(move);
    const selected = positions ? positions.from : adapter.hintPosition?.(session.state);
    setSuggestion(move === undefined ? null : { state: session.state, move });
    if (selected) setSession({ ...session, selected });
    setShowLegalMoves(true);
    setHinting(true);
    setHintsShown((count) => count + 1);
    announcePrompt(legalPromptFor(adapter, currentPlayer));
  };

  const handleHint = () => {
    if (hintTask.current) return;
    setShakeMarker(0);
    const lessonMove = lessonHintMove(adapter, lesson, session.state);
    if (lessonMove !== undefined) {
      showHint(lessonMove);
    } else if (suggestion && suggestion.state === session.state) {
      showHint(suggestion.move);
    } else if (typeof Worker === 'undefined') {
      showHint();
    } else {
      setHinting(false);
      setMessage('小兔子正在幫你想一步好棋…');
      const task = startNpcRequest({
        gameId: adapter.id,
        state: adapter.rules.serialize(session.state),
        difficulty: 'thinking',
        hint: true,
      });
      hintTask.current = task;
      // A cancelled request belongs to an older position; any other failure still points at a legal move.
      const settle = (move?: unknown) => {
        if (hintTask.current !== task) return;
        hintTask.current = null;
        showHint(move);
      };
      task.result.then(settle, () => settle());
    }
    const data = appDataRef.current;
    const progress = data.progress[adapter.id] ?? { completedLessons: [], hintCount: 0 };
    const nextHintCount = sessionHintCount + 1;
    const nextData: AppDataV1 = {
      ...data,
      progress: {
        ...data.progress,
        [adapter.id]: { ...progress, hintCount: progress.hintCount + 1 },
      },
    };
    setSessionHintCount(nextHintCount);
    save(session, undefined, pendingPromotion, {
      hintCount: nextHintCount,
      sourceData: nextData,
    });
  };

  const handleRestart = () => {
    cancelNpcRef.current();
    setNpcError(null);
    const nextSession = makeSession(adapter, mode, initialLesson);
    const nextSessionId = createSessionId();
    const nextDifficulty = currentDifficulty(appDataRef.current, adapter.id);
    setSession(nextSession);
    setSessionId(nextSessionId);
    setSessionDifficulty(nextDifficulty);
    setSessionHintCount(0);
    setPaused(false);
    setPendingPromotion(null);
    setHinting(false);
    setShakeMarker(0);
    setShowLegalMoves(!lesson);
    setMessage(lesson
      ? adapter.lessonVoice[lesson.voiceKey]
      : freeMessageFor(adapter, adapter.rules.currentPlayer(nextSession.state)));
    save(nextSession, undefined, null, {
      sessionId: nextSessionId,
      difficulty: nextDifficulty,
      hintCount: 0,
    });
  };

  const board = adapter.cells(session, showLegalMoves);
  const suggestedMove = hinting && suggestion && suggestion.state === session.state ? suggestion.move : undefined;
  const hint = hinting && ((suggestedMove === undefined
    ? adapter.hintDestination?.(session.state)
    : adapter.movePositions?.(suggestedMove)?.to)
    ?? board.find(cell => cell.legalDestination)?.position);
  const parity = shakeMarker % 2 ? 'odd' : 'even';
  const cells = board.map(cell => {
    const at = (p: Position) => p.row === cell.position.row && p.col === cell.position.col;
    const feedback = hint && (at(hint) || cell.selected) ? 'hint-cell'
      : shakeMarker && illegalCell && at(illegalCell) ? `shake-${parity}`
      : shakeMarker && cell.legalDestination ? `flash-${parity}` : '';
    return { ...cell, feedback };
  });

  return (
    <main className={`game-screen game-screen-${adapter.id}${largeHoles && !compactCheckers ? " large-holes" : ""}`}>
      <header className="game-header">
        <button className="quiet-button" type="button" onClick={handleExit}>← 回森林地圖</button>
        <h1>{adapter.title}</h1>
      </header>
      <div className="game-layout">
        <section className="coach-panel" aria-label="小兔子教練">
          <div className={`scene scene-${adapter.id}`} aria-hidden="true" />
          {rewardFeedback.length > 0 && (
            <div aria-live="polite" className="reward-feedback game-reward-feedback" role="status">
              <span>新貼紙來了：{rewardFeedback.join('、')}。想看時再去我的樹屋。</span>
              <button aria-label="關閉貼紙提示" type="button" onClick={() => setRewardFeedback([])}>
                繼續玩
              </button>
            </div>
          )}
          <p className="current-player" aria-live="polite">
            {gameFinished ? '棋局結束' : npcOwnsTurn ? npcError ? '森林夥伴需要再試一次' : '森林夥伴正在想' : adapter.turnLabel(currentPlayer)}
          </p>
          <p aria-live="polite" className="rabbit-coach">
            <span aria-hidden="true" className="coach-rabbit">🐰</span>
            <span>{message}</span>
          </p>
          <button className="replay" type="button" aria-label="重聽語音提示"
            disabled={!sound || !voice} onClick={() => {
              cancelPrompt();
              if (audioPrompt && message === PROMPT_COPY[audioPrompt.key]) {
                coachPrompt(audioPrompt.key, { enabled: true, userInteracted: true });
              } else if (message === openingMessage.current) {
                coachPrompt(openingKey.current, { enabled: true, copy: message, userInteracted: true });
              } else {
                void playPrompt('choose-move', { copy: message, userInteracted: true });
              }
            }}>🔊 重聽</button>
          {gameId === 'checkers' && !compactCheckers && (
            <button type="button" className="quiet-button" aria-pressed={largeHoles}
              onClick={() => setLargeHoles(!largeHoles)}>
              {largeHoles ? '看完整棋盤' : '放大棋洞'}
            </button>
          )}
          {npcError && npcOwnsTurn && !paused && (
            <div role="alert" className="npc-error">
              <p>{npcError}</p>
              <button className="lesson-piece-control" type="button" onClick={() => setNpcAttempt(attempt => attempt + 1)}>再試一次</button>
            </div>
          )}
          {lesson && (
            <p className="lesson-goal">任務：{lesson.goal}</p>
          )}
          {lesson && (
            <button
              className="lesson-piece-control"
              type="button"
              aria-pressed={showLegalMoves}
              disabled={paused || npcOwnsTurn || showHandoff || gameFinished || jungleTooNarrow}
              onClick={() => {
                setShowLegalMoves(true);
                setHinting(false);
                setShakeMarker(0);
                announcePrompt(legalPromptFor(adapter, currentPlayer));
              }}
            >
              <span aria-hidden="true" className={adapter.id === 'reversi' ? 'disc disc-white' : 'lesson-paw'}>
                {adapter.id === 'reversi' ? '' : adapter.lessonControlGlyph}
              </span>
              {adapter.lessonControlLabel}
            </button>
          )}
        </section>
        <section className="board-panel" aria-label="棋盤區">
          {gameId === 'morris' && <MorrisStatus state={session.state} />}
          {gameId === 'grape' ? (
            <GrapeBoard key={`${sessionId}:${JSON.stringify(session.state)}:${session.history.length}`}
              onSelect={() => playSelectSfx(sound)} onIllegal={rejectMove}
              state={grapeRules.deserialize(session.state)}
              disabled={paused || npcOwnsTurn || showHandoff || gameFinished}
              rotated={boardRotated} hintCount={hintsShown} hintTake={(suggestedMove as GrapeMove | undefined)?.take} onMove={completeMove} />
          ) : jungleTooNarrow ? (
            <div aria-label="需要較寬的畫面" className="width-notice" role="status">
              <span aria-label="轉動畫面的小兔子" role="img">🐰↻</span>
              <strong>請把裝置轉成橫向</strong>
              <p>鬥獸棋需要至少 336px，才能讓每個棋格保持 48px。</p>
            </div>
          ) : compactCheckers ? (
            <CompactCheckersView
              cells={cells}
              currentPlayer={currentPlayer}
              disabled={paused || npcOwnsTurn || showHandoff || gameFinished || pendingPromotion !== null}
              rotated={boardRotated}
              onPositionPress={handleCellPress}
            />
          ) : compactChess ? (
            <CompactChessView
              cells={cells}
              currentPlayer={currentPlayer}
              disabled={paused || npcOwnsTurn || showHandoff || gameFinished || pendingPromotion !== null}
              rotated={boardRotated}
              onPositionPress={handleCellPress}
            />
          ) : compactXiangqi ? (
            <CompactXiangqiView
              cells={cells}
              currentPlayer={currentPlayer}
              disabled={paused || npcOwnsTurn || showHandoff || gameFinished}
              rotated={boardRotated}
              onPositionPress={handleCellPress}
            />
          ) : <BoardView
            cells={cells}
            disabled={paused || npcOwnsTurn || showHandoff || gameFinished || pendingPromotion !== null}
            rotated={boardRotated}
            size={adapter.cols(session.state)}
            rows={adapter.rows(session.state)}
            cols={adapter.cols(session.state)}
            boardLabel={adapter.boardLabel}
            boardClassName={adapter.boardClassName}
            target48={adapter.id === 'jungle' || adapter.id === 'checkers'
              || adapter.id === 'chess' || adapter.id === 'xiangqi'
              || adapter.cols(session.state) === 8}
            shakeMarker={shakeMarker}
            onCellPress={handleCellPress}
          />}
        </section>
      </div>
      {!jungleTooNarrow && (
        <footer className={`game-tools${moveHintsEnabled ? '' : ' game-tools--without-hint'}`}>
        {moveHintsEnabled && (
          <button aria-label="小兔子提示" type="button" disabled={npcOwnsTurn || gameFinished} onClick={handleHint}>
            <span role="img" aria-label="提示燈籠">🏮</span><span>提示</span>
          </button>
        )}
        <button
          aria-label="悔棋"
          aria-disabled={npcOwnsTurn || gameFinished}
          type="button"
          disabled={npcOwnsTurn || gameFinished}
          onClick={handleUndo}
        >
          <span role="img" aria-label="悔棋腳印">↶</span><span>悔棋</span>
        </button>
        <button aria-label="暫停" type="button" disabled={gameFinished} onClick={() => { cancelNpcRef.current(); setPaused(true); }}>
          <span role="img" aria-label="暫停樹樁">Ⅱ</span><span>暫停</span>
        </button>
        </footer>
      )}
      {gameFinished && !jungleTooNarrow && (
        <section aria-label="棋局結束" className="game-over-card" role="status">
          <span aria-label={session.result.status === 'draw' ? '平手樹葉' : partnerWon ? '加油小芽' : '勝利獎盃'} role="img">
            {session.result.status === 'draw' ? '🍃' : partnerWon ? '🌱' : '🏆'}
          </span>
          <strong>{session.result.status === 'draw'
            ? '這局平手'
            : partnerWon
            ? '這局森林夥伴贏了，你下得很認真！'
            : `${adapter.id === 'morris'
              ? session.result.winner === 'first' ? '紅圈' : '藍三角'
              : adapter.id === 'grape'
              ? session.result.winner === 'first' ? '一號小棋手' : '二號小棋手'
              : adapter.id === 'jungle'
              ? session.result.winner === 'first' ? '綠方' : '金方'
              : adapter.id === 'checkers'
                ? session.result.winner === 'first' ? '紅方' : '藍方'
                : adapter.id === 'chess'
                  ? session.result.winner === 'first' ? '白方' : '黑方'
                  : adapter.id === 'xiangqi'
                    ? session.result.winner === 'first' ? '紅方' : '黑方'
                  : session.result.winner === 'first' ? '黑棋' : '白棋'}獲勝`}</strong>
          <button type="button" onClick={handleRestart}>{partnerWon ? '再挑戰一次' : '再玩一次'}</button>
          <button type="button" onClick={handleExit}>回森林地圖</button>
        </section>
      )}
      {paused && (
        <section aria-labelledby="pause-title" className="pause-layer" role="dialog" aria-modal="true">
          <div className="pause-card">
            <span aria-hidden="true">🐰</span>
            <h2 id="pause-title">棋局暫停</h2>
            <p>伸伸手、看看遠方，想玩時再回來。</p>
            <button type="button" onClick={() => setPaused(false)}>繼續玩</button>
            <button type="button" onClick={handleRestart}>重新開始</button>
            <button type="button" onClick={handleExit}>回森林地圖</button>
          </div>
        </section>
      )}
      <RestReminder
        active={!paused && !jungleTooNarrow && !showHandoff
          && session.result.status === 'playing'}
        minutes={currentSettings.restReminderMinutes}
        onTakeBreak={() => { cancelNpcRef.current(); setPaused(true); }}
      />
      {pendingPromotion && (
        <section
          aria-label="選擇升變棋子"
          aria-modal="true"
          className="promotion-layer"
          role="dialog"
        >
          <div className="promotion-card">
            <span aria-hidden="true" className="promotion-owl">🦉</span>
            <h2>小兵要變成哪一位夥伴？</h2>
            <div className="promotion-choices">
              {PROMOTION_CHOICES.map((choice) => {
                const move = pendingPromotion.moves.find((candidate) => (
                  adapter.promotionForMove?.(candidate) === choice.promotion
                ));
                return (
                  <button
                    aria-label={choice.label}
                    data-target-size="48px"
                    key={choice.promotion}
                    type="button"
                    onClick={() => move !== undefined && completeMove(move)}
                  >
                    <span aria-hidden="true">{choice.glyph}</span>
                    <strong>{choice.label.replace('升變成', '')}</strong>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}
      {showHandoff && mode === 'local-two-player' && (
        <div className="handoff-overlay" role="status">換你囉</div>
      )}
    </main>
  );
}
