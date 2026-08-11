/// <reference types="vite-plugin-pwa/client" />

export type PwaNotice = {
  readonly kind: 'update-ready' | 'offline-ready' | 'error';
  readonly onUpdate?: () => void;
  readonly onDismiss: () => void;
};

export interface PwaRegistrationCallbacks {
  readonly onUpdateReady: (update: () => Promise<void>) => void;
  readonly onOfflineReady: () => void;
  readonly onError: () => void;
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
        onNeedRefresh: () => {
          if (active) callbacks.onUpdateReady(() => updateServiceWorker(false));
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
