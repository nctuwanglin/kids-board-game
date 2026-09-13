import type { PwaNotice } from '../../core/pwa/registration';
import { isUpdateNotice } from '../../core/pwa/usePwaNotice';

export function UpdateBanner({notice, onOpen}: {notice?: PwaNotice; onOpen: () => void}) {
  if (!notice || !isUpdateNotice(notice)) return null;
  return <section className="map-update-banner" role="status" aria-label="森林版本提醒">
    <span aria-hidden="true" className="update-rabbit">🐰</span>
    <div>
      <strong>{notice.kind === 'update-prepared' ? '新版已準備好' : notice.kind === 'update-in-progress' ? '森林正在更新中' : notice.kind === 'update-error' ? '更新還沒完成，請家長協助' : '有新版本，請家長協助更新'}</strong>
      <p>{notice.kind === 'update-prepared' ? '請家長關閉所有琪琪森林分頁，再重新開啟遊戲。' : '遊戲可以繼續玩，更新不會自動中斷棋局。'}</p>
      <div className="map-update-actions">
        <button type="button" onClick={onOpen}>{notice.kind === 'update-ready' || notice.kind === 'update-error' ? '前往更新' : '查看更新狀態'}</button>
        <button type="button" onClick={notice.onDismiss}>稍後提醒</button>
      </div>
    </div>
  </section>;
}
