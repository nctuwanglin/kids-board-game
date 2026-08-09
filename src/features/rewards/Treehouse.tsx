import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import type { AppDataV1 } from '../../core/storage/schema';
import {
  REWARD_CATALOG,
  placeReward,
  removePlacement,
  rewardById,
} from './rewards';

export interface TreehouseProps {
  readonly data: AppDataV1;
  readonly onChange: (data: AppDataV1) => void;
  readonly onBack: () => void;
}

export function Treehouse({ data, onChange, onBack }: TreehouseProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const unlocked = new Set(data.rewards.unlocked);
  const selected = selectedId ? rewardById(selectedId) : undefined;

  const placeSelected = (x: number, y: number) => {
    if (!selected) return;
    const next = placeReward(data, selected.id, x, y);
    if (next === data) return;
    onChange(next);
    setFeedback(`${selected.name}放進樹屋了。`);
  };

  const placeFromPointer = (event: MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    placeSelected(
      (event.clientX - bounds.left) / bounds.width,
      (event.clientY - bounds.top) / bounds.height,
    );
  };

  const placeFromKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    placeSelected(0.5, 0.5);
  };

  const collectSelected = () => {
    if (!selected) return;
    const next = removePlacement(data, selected.id);
    if (next === data) return;
    onChange(next);
    setFeedback(`${selected.name}回到收藏冊了。`);
  };

  return (
    <main className="treehouse-screen">
      <header className="treehouse-header">
        <button aria-label="回森林地圖" className="quiet-button" type="button" onClick={onBack}>
          ← 回森林地圖
        </button>
        <div>
          <span aria-label="樹屋小兔子" className="treehouse-rabbit" role="img">🐰</span>
          <div>
            <h1>我的樹屋</h1>
            <p>選一張貼紙，再點樹屋裡喜歡的位置。</p>
          </div>
        </div>
      </header>

      <section className="treehouse-layout">
        <div
          aria-label="樹屋布置區"
          className="treehouse-zone"
          data-coordinate-space="normalized-0-1"
          data-keyboard-placement="center"
          onClick={placeFromPointer}
          onKeyDown={placeFromKeyboard}
          role="button"
          tabIndex={0}
        >
          <span aria-hidden="true" className="treehouse-canopy">🌳</span>
          <span aria-hidden="true" className="treehouse-cabin">▱</span>
          {Object.entries(data.rewards.placements).map(([id, placement]) => {
            const reward = rewardById(id);
            if (!reward) return null;
            return (
              <span
                aria-label={`樹屋裡的${reward.name}`}
                className="placed-sticker"
                key={id}
                role="img"
                style={{
                  '--sticker-x': String(placement.x),
                  '--sticker-y': String(placement.y),
                } as CSSProperties}
              >
                {reward.pictogram}
              </span>
            );
          })}
        </div>

        <section aria-labelledby="collection-title" className="sticker-collection">
          <div className="collection-heading">
            <div>
              <h2 id="collection-title">故事貼紙收藏冊</h2>
              <p>已收集 {data.rewards.unlocked.length}／{REWARD_CATALOG.length} 張</p>
            </div>
            {selected && data.rewards.placements[selected.id] && (
              <button className="collect-button" type="button" onClick={collectSelected}>
                收回收藏冊
              </button>
            )}
          </div>
          {data.rewards.unlocked.length === 0 && (
            <p className="empty-collection">完成課程或棋局後，故事貼紙會來到這裡。</p>
          )}
          <div className="sticker-grid">
            {REWARD_CATALOG.map((reward) => unlocked.has(reward.id) ? (
              <button
                aria-label={`${reward.name}，${reward.source}`}
                aria-pressed={selectedId === reward.id}
                className="sticker-button"
                data-target-size="48px"
                key={reward.id}
                type="button"
                onClick={() => {
                  setSelectedId(reward.id);
                  setFeedback(data.rewards.placements[reward.id]
                    ? `${reward.name}已經在樹屋裡，可以換位置或收回。`
                    : `選好${reward.name}了，點點樹屋吧。`);
                }}
              >
                <span aria-hidden="true">{reward.pictogram}</span>
                <small>{reward.name}</small>
              </button>
            ) : (
              <span
                aria-label={`${reward.name}尚未收集`}
                className="locked-sticker"
                key={reward.id}
                role="img"
              >
                <span aria-hidden="true">?</span>
              </span>
            ))}
          </div>
        </section>
      </section>

      {feedback && (
        <div aria-live="polite" className="reward-feedback" role="status">
          <span>{feedback}</span>
          <button aria-label="關閉貼紙提示" type="button" onClick={() => setFeedback('')}>知道了</button>
        </div>
      )}
    </main>
  );
}
