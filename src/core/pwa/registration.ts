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
  let release: ServiceWorkerRegistration | undefined;
  // Phones keep a page open for days, so look for a new release whenever it is opened again.
  const checkForRelease = () => {
    if (document.visibilityState === 'visible') void release?.update().catch(() => undefined);
  };
  // Tells sw-takeover.js that this page changes release by itself.
  const answerProbe = ({ data, ports }: MessageEvent) => {
    if (data?.type === 'QIQI_RELEASE_PROBE') ports[0]?.postMessage('ready');
  };
  document.addEventListener('visibilitychange', checkForRelease);
  navigator.serviceWorker?.addEventListener('message', answerProbe);
  void import('virtual:pwa-register')
    .then(({ registerSW }) => {
      if (!active) return;
      let updateServiceWorker: (reloadPage?: boolean) => Promise<void> = async () => undefined;
      updateServiceWorker = registerSW({
        immediate: true,
        onRegisteredSW: (_url, registration) => { release = registration; },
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
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', checkForRelease);
    navigator.serviceWorker?.removeEventListener('message', answerProbe);
  };
};
