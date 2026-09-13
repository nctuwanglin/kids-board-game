/// <reference types="vite-plugin-pwa/client" />

export type PwaNotice = {
  readonly kind: 'update-ready' | 'update-in-progress' | 'update-error' | 'update-prepared' | 'offline-ready' | 'error';
  readonly message?: string;
  readonly onUpdate?: () => void;
  readonly onDismiss: () => void;
};

export interface PwaRegistrationCallbacks {
  readonly onUpdateReady: (update: () => Promise<void>) => void;
  readonly onOfflineReady: () => void;
  readonly onError: () => void;
  readonly onUpdatePrepared: () => void;
}

export type PwaRegistrar = (callbacks: PwaRegistrationCallbacks) => () => void;

export const registerPwa: PwaRegistrar = (callbacks) => {
  let active = true;
  void import('virtual:pwa-register')
    .then(({ registerSW }) => {
      if (!active) return;
      let updateServiceWorker: (reloadPage?: boolean) => Promise<void> = async () => undefined;
      updateServiceWorker = registerSW({
        immediate: true,
        onNeedReload: () => {
          if (active) callbacks.onUpdatePrepared();
        },
        onNeedRefresh: () => {
          if (active) callbacks.onUpdateReady(() => updateServiceWorker());
        },
        onOfflineReady: () => {
          if (active) callbacks.onOfflineReady();
        },
        onRegisterError: () => {
          if (active) callbacks.onError();
        },
      });
    })
    .catch(() => {
      if (active) callbacks.onError();
    });
  return () => { active = false; };
};
