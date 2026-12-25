import { useEffect, useState } from 'react';
import type { PwaNotice, PwaRegistrar } from './registration';

const UPDATE_TIMEOUT_MS = 30_000;
const REMIND_AFTER_MS = 10 * 60_000;
type NoticeState = Omit<PwaNotice, 'onDismiss'>;
export const isUpdateNotice = (notice?: Pick<PwaNotice, 'kind'>) => notice?.kind.startsWith('update-') ?? false;

const reloadWindow = () => window.location.reload();

export function usePwaNotice(
  register: PwaRegistrar,
  page: string,
  reload: () => void = reloadWindow,
): PwaNotice | undefined {
  const [notice, setNotice] = useState<NoticeState>();
  const [snoozed, setSnoozed] = useState(false);

  useEffect(() => {
    let active = true;
    let pending = false;
    let prepared = false;
    let attempt = 0;
    let timeout: number | undefined;
    let update: (() => Promise<void>) | undefined;
    const clearTimeout = () => { window.clearTimeout(timeout); timeout = undefined; };
    const show = (next: NoticeState) => {
      if (!active) return;
      setNotice(next);
      setSnoozed(false);
    };
    const fail = (message: string) => {
      if (!active || prepared) return;
      clearTimeout();
      pending = false;
      attempt += 1;
      show({kind: 'update-error', message, onUpdate: requestUpdate});
    };
    const requestUpdate = () => {
      if (!active || pending || prepared || !update) return;
      pending = true;
      const currentAttempt = ++attempt;
      show({kind: 'update-in-progress'});
      timeout = window.setTimeout(() => fail('等候更新超過 30 秒，尚未確認完成。請確認網路後重試。'), UPDATE_TIMEOUT_MS);
      // Sending the request is not completion: wait for the controller callback.
      void (async () => { await update(); })().catch(() => {
        if (active && attempt === currentAttempt) fail('更新未完成，可能是網路中斷或瀏覽器暫時無法更新。請確認網路後重試。');
      });
    };
    const unregister = register({
      onUpdateReady: action => {
        if (!active || pending) return;
        prepared = false;
        update = action;
        show({kind: 'update-ready', onUpdate: requestUpdate});
      },
      onUpdatePrepared: () => {
        if (!active) return;
        clearTimeout();
        prepared = true;
        pending = false;
        attempt += 1;
        show({kind: 'update-prepared'});
      },
      onOfflineReady: () => { if (!update && !prepared) show({kind: 'offline-ready'}); },
      onError: () => {
        if (update && !prepared) fail('更新未完成，瀏覽器暫時無法準備新版。請確認網路後重試。');
        else if (!prepared) show({kind: 'error'});
      },
    });
    return () => { active = false; clearTimeout(); unregister(); };
  }, [register]);

  // The forest map is between games: change release there without asking anyone.
  useEffect(() => {
    if (page !== 'map') return;
    if (notice?.kind === 'update-ready') notice.onUpdate?.();
    else if (notice?.kind === 'update-prepared') reload();
  }, [notice, page, reload]);

  useEffect(() => {
    if (page === 'map' || page === 'parent') setSnoozed(false);
  }, [page]);
  useEffect(() => {
    if (!snoozed) return;
    const timer = window.setTimeout(() => setSnoozed(false), REMIND_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [snoozed]);

  if (!notice || snoozed) return undefined;
  return {...notice, onDismiss: () => {
    if (isUpdateNotice(notice)) setSnoozed(true);
    else setNotice(undefined);
  }};
}
