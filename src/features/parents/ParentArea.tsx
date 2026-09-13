import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { GAME_CATALOG } from '../../app/gameCatalog';
import type { GameId } from '../../core/game/types';
import {
  createDefaultAppData,
  type AppDataV1,
  type GameSummary,
} from '../../core/storage/schema';
import {
  CLEAR_APP_DATA_CONFIRMATION,
  clearAppData,
  saveAppData,
  type LoadResult,
  type StorageAdapter,
} from '../../core/storage/store';
import { LESSONS } from '../lessons/catalog';
import { getCompletedLessons } from '../lessons/progress';
import { rewardById } from '../rewards/rewards';
import { ParentGate } from './ParentGate';
import type { PwaNotice } from '../../core/pwa/registration';

type OperationWarning = LoadResult['warning'] | 'save-failed' | 'clear-failed';

export interface ParentAreaProps {
  readonly data: AppDataV1;
  readonly storage: StorageAdapter;
  readonly initialWarning?: LoadResult['warning'];
  readonly onBack: () => void;
  readonly onChange: (data: AppDataV1) => void;
  readonly onReset: (data: AppDataV1) => void;
  readonly onStorageAvailable?: () => void;
  readonly onStorageUnavailable?: () => void;
  readonly pwaNotice?: PwaNotice;
}

const LESSONS_BY_GAME: Readonly<Record<GameId, readonly { id: string; goal: string }[]>> = {
  grape: LESSONS.grape,
  morris: LESSONS.morris,
  xiangqi: LESSONS.xiangqi,
  chess: LESSONS.chess,
  checkers: LESSONS.checkers,
  jungle: LESSONS.jungle,
  reversi: LESSONS.reversi,
};

const DIFFICULTY_LABELS = {
  practice: '一起練習',
  thinking: '動動腦',
  expert: '小小高手',
} as const;

const WARNING_COPY: Record<Exclude<OperationWarning, undefined>, string> = {
  'corrupt-data': '部分保存資料損壞，已保留目前可讀取的課程、棋局、貼紙與設定。',
  'unsupported-version': '資料來自較新的版本，已保留目前可以安全讀取的內容。',
  'storage-unavailable': '瀏覽器儲存目前無法使用。遊戲可繼續，但目前無法保存。',
  'save-failed': '這次變更只保留在目前畫面。遊戲可繼續，但目前無法保存。',
  'clear-failed': '目前無法清除保存資料，原有資料仍保留，請稍後再試。',
};

function summaryResultLabel(summary: GameSummary): string {
  if (summary.mode === 'local-two-player') {
    if (summary.result === 'draw') return '和局';
    return summary.result === 'win' ? '先手獲勝' : '後手獲勝';
  }
  if (summary.result === 'draw') return '平手';
  return summary.result === 'win' ? '獲勝' : '落敗';
}

function summaryActivityLabel(summary: GameSummary): string {
  if (summary.activity.type === 'free') return '自由對局';
  const lessonId = summary.activity.lessonId;
  const lesson = LESSONS_BY_GAME[summary.gameId]
    .find(({ id }) => id === lessonId);
  return lesson ? `課程：${lesson.goal}` : '課程對局';
}

function formatCompletedAt(timestamp: number): string {
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(timestamp));
}

function ProgressSummary({ data }: { readonly data: AppDataV1 }) {
  return (
    <section aria-labelledby="parent-progress-title" className="parent-progress" role="region">
      <h2 id="parent-progress-title">各棋種學習進度</h2>
      <div className="parent-progress-grid">
        {GAME_CATALOG.map((game) => {
          const completed = getCompletedLessons(data, game.id);
          const completedSet = new Set<string>(completed);
          const concepts = LESSONS_BY_GAME[game.id]
            .filter(({ id }) => completedSet.has(id))
            .map(({ goal }) => goal);
          return (
            <article className="parent-game-summary" key={game.id}>
              <h3>{game.gameName}：完成 {completed.length}／4 階段</h3>
              <p>累計使用提示 {data.progress[game.id]?.hintCount ?? 0} 次</p>
              {concepts.length > 0 ? (
                <ul aria-label={`${game.gameName}已學會的概念`}>
                  {concepts.map((concept) => <li key={concept}>{concept}</li>)}
                </ul>
              ) : <p className="parent-empty">還沒有完成的課程概念。</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function RecentGames({ data }: { readonly data: AppDataV1 }) {
  const recent = [...data.gameSummaries]
    .sort((a, b) => b.completedAt - a.completedAt || b.id.localeCompare(a.id))
    .slice(0, 10);
  return (
    <section className="parent-recent">
      <h2>最近完成的棋局</h2>
      {recent.length === 0 ? <p className="parent-empty">還沒有完成的棋局。</p> : (
        <ol aria-label="最近完成的棋局">
          {recent.map((summary) => {
            const game = GAME_CATALOG.find(({ id }) => id === summary.gameId);
            return (
              <li key={summary.id}>
                <strong>{game?.gameName ?? '棋局'}・{summaryResultLabel(summary)}</strong>
                <span>{summary.mode === 'single' ? '單人' : '雙人同機'}</span>
                <span>{summaryActivityLabel(summary)}</span>
                {summary.mode === 'single' && <span>{DIFFICULTY_LABELS[summary.difficulty]}</span>}
                <span>使用提示 {summary.hints} 次</span>
                <time dateTime={new Date(summary.completedAt).toISOString()}>
                  {formatCompletedAt(summary.completedAt)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function RewardSummary({ data }: { readonly data: AppDataV1 }) {
  const rewards = data.rewards.unlocked.flatMap((id) => {
    const reward = rewardById(id);
    return reward ? [reward] : [];
  });
  return (
    <section className="parent-rewards">
      <h2>故事貼紙</h2>
      {rewards.length === 0 ? <p className="parent-empty">還沒有取得故事貼紙。</p> : (
        <>
          <p>已取得 {rewards.length} 張故事貼紙</p>
          <p>{rewards.map(({ name }) => name).join('、')}</p>
        </>
      )}
    </section>
  );
}

export function ParentArea({
  data,
  storage,
  initialWarning,
  onBack,
  onChange,
  onReset,
  onStorageAvailable,
  onStorageUnavailable,
  pwaNotice,
}: ParentAreaProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [warning, setWarning] = useState<OperationWarning>(initialWarning);
  const [showReset, setShowReset] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resetInProgressRef = useRef(false);

  useEffect(() => {
    if (unlocked) headingRef.current?.focus();
  }, [unlocked]);

  useEffect(() => {
    if (!showReset) return undefined;
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setShowReset(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [showReset]);

  if (!unlocked) return <ParentGate onBack={onBack} onUnlock={() => setUnlocked(true)} />;

  const updateSettings = (settings: AppDataV1['settings']) => {
    const nextData = { ...data, settings };
    const result = saveAppData(storage, nextData);
    onChange(nextData);
    if (!result.ok) {
      setWarning('save-failed');
      onStorageUnavailable?.();
    } else {
      setWarning((current) => (
        current === 'save-failed' || current === 'storage-unavailable' ? undefined : current
      ));
      onStorageAvailable?.();
    }
  };

  const updateSetting = <K extends keyof AppDataV1['settings']>(
    key: K,
    value: AppDataV1['settings'][K],
  ) => updateSettings({ ...data.settings, [key]: value });

  const confirmReset = () => {
    if (resetInProgressRef.current) return;
    resetInProgressRef.current = true;
    const result = clearAppData(storage, CLEAR_APP_DATA_CONFIRMATION);
    resetInProgressRef.current = false;
    if (!result.ok) {
      setShowReset(false);
      setWarning('clear-failed');
      onStorageUnavailable?.();
      return;
    }
    setShowReset(false);
    setWarning(undefined);
    onReset(createDefaultAppData());
  };

  const checkbox = (
    label: string,
    key: 'voice' | 'sound' | 'moveHints' | 'rotateTwoPlayerBoard',
  ) => (
    <label className="parent-setting parent-setting-toggle">
      <span>{label}</span>
      <input
        checked={data.settings[key]}
        type="checkbox"
        onChange={(event) => updateSetting(key, event.currentTarget.checked)}
      />
    </label>
  );

  return (
    <main className="parent-screen">
      <header className="parent-header">
        <button aria-label="回森林地圖" className="parent-back-button" type="button" onClick={onBack}>
          ← 回森林地圖
        </button>
        <div>
          <span aria-hidden="true">📖</span>
          <div>
            <p>森林手冊</p>
            <h1 ref={headingRef} tabIndex={-1}>家長專區</h1>
          </div>
        </div>
      </header>

      <div className="parent-dashboard">
        {warning && <p className="parent-warning" role="alert">{WARNING_COPY[warning]}</p>}
        {pwaNotice && (
          <section aria-label="離線與更新狀態" className="parent-pwa-status" role="status">
            <p>{pwaNotice.kind === 'update-ready'
              ? '有新的森林版本可以使用。'
              : pwaNotice.kind === 'update-in-progress'
                ? '正在更新，請保持網路連線，稍候完成。'
              : pwaNotice.kind === 'update-error'
                ? pwaNotice.message ?? '更新未完成，請確認網路後重試。'
              : pwaNotice.kind === 'update-prepared'
                ? '更新已準備好，下次開啟時生效。'
              : pwaNotice.kind === 'offline-ready'
                ? '遊戲已準備好，沒有網路時也能繼續玩。'
                : '離線功能目前無法準備，連上網路時仍可正常遊玩。'}</p>
            {pwaNotice.kind === 'update-prepared' && <p>請關閉所有琪琪森林分頁（包含主畫面開啟的遊戲），再重新開啟。請勿清除瀏覽器資料，以免失去本機進度。</p>}
            <div>
              {(pwaNotice.kind === 'update-ready' || pwaNotice.kind === 'update-error') && pwaNotice.onUpdate && (
                <button type="button" onClick={pwaNotice.onUpdate}>{pwaNotice.kind === 'update-error' ? '重新嘗試' : '立即更新'}</button>
              )}
              {pwaNotice.kind === 'update-in-progress' && <button type="button" disabled>更新中…</button>}
              <button type="button" onClick={pwaNotice.onDismiss}>
                {pwaNotice.kind === 'update-ready' || pwaNotice.kind === 'update-error' ? '稍後再說' : '知道了'}
              </button>
            </div>
          </section>
        )}

        <section className="parent-settings" aria-labelledby="parent-settings-title">
          <h2 id="parent-settings-title">遊戲設定</h2>
          <div className="parent-settings-grid">
            <label className="parent-setting">
              <span>森林夥伴難度</span>
              <select
                aria-label="森林夥伴難度"
                value={data.settings.npcDifficulty}
                onChange={(event: ChangeEvent<HTMLSelectElement>) => updateSetting(
                  'npcDifficulty',
                  event.currentTarget.value as AppDataV1['settings']['npcDifficulty'],
                )}
              >
                <option value="auto">自動調整</option>
                <option value="practice">一起練習</option>
                <option value="thinking">動動腦</option>
                <option value="expert">小小高手</option>
              </select>
            </label>
            {checkbox('語音引導', 'voice')}
            {checkbox('操作音效', 'sound')}
            {checkbox('落子提示', 'moveHints')}
            <label className="parent-setting">
              <span>休息提醒</span>
              <select
                aria-label="休息提醒"
                value={String(data.settings.restReminderMinutes)}
                onChange={(event) => updateSetting(
                  'restReminderMinutes',
                  event.currentTarget.value === '15' ? 15 : 0,
                )}
              >
                <option value="15">每 15 分鐘</option>
                <option value="0">關閉</option>
              </select>
            </label>
            {checkbox('雙人棋盤自動轉向', 'rotateTwoPlayerBoard')}
          </div>
        </section>

        <ProgressSummary data={data} />
        <div className="parent-secondary-grid">
          <RecentGames data={data} />
          <RewardSummary data={data} />
        </div>

        <section className="parent-reset-zone">
          <h2>本機資料</h2>
          <p>只有需要讓這台裝置重新開始時才使用。</p>
          <button className="parent-reset-button" type="button" onClick={() => setShowReset(true)}>
            重設全部資料
          </button>
        </section>
      </div>

      {showReset && (
        <div className="parent-reset-layer">
          <section
            aria-labelledby="parent-reset-title"
            aria-modal="true"
            className="parent-reset-dialog"
            role="dialog"
          >
            <h2 id="parent-reset-title">重設全部資料</h2>
            <p>這會刪除課程進度、保存的棋局、故事貼紙與所有家長設定，而且無法復原。</p>
            <div>
              <button type="button" onClick={() => setShowReset(false)}>取消</button>
              <button type="button" onClick={confirmReset}>確認清除且無法復原</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
