import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

const HOLD_DURATION_MS = 3_000;
const PROGRESS_UPDATE_MS = 100;

export interface ParentGateProps {
  readonly onBack?: () => void;
  readonly onUnlock: () => void;
}

export function ParentGate({ onBack, onUnlock }: ParentGateProps) {
  const [remainingMs, setRemainingMs] = useState(HOLD_DURATION_MS);
  const sourceRef = useRef<'pointer' | 'keyboard' | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const unlockedRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const clearTimers = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    timeoutRef.current = null;
    intervalRef.current = null;
  };

  const cancelHold = () => {
    if (unlockedRef.current) return;
    clearTimers();
    sourceRef.current = null;
    pointerIdRef.current = null;
    setRemainingMs(HOLD_DURATION_MS);
  };

  const finishHold = () => {
    if (unlockedRef.current || sourceRef.current === null) return;
    unlockedRef.current = true;
    clearTimers();
    sourceRef.current = null;
    pointerIdRef.current = null;
    setRemainingMs(0);
    onUnlock();
  };

  const startHold = (source: 'pointer' | 'keyboard', pointerId?: number) => {
    if (unlockedRef.current || sourceRef.current !== null) return;
    sourceRef.current = source;
    pointerIdRef.current = source === 'pointer' ? (pointerId ?? 0) : null;
    startedAtRef.current = Date.now();
    setRemainingMs(HOLD_DURATION_MS);
    intervalRef.current = window.setInterval(() => {
      setRemainingMs(Math.max(0, HOLD_DURATION_MS - (Date.now() - startedAtRef.current)));
    }, PROGRESS_UPDATE_MS);
    timeoutRef.current = window.setTimeout(finishHold, HOLD_DURATION_MS);
  };

  useEffect(() => {
    const handleWindowBlur = () => cancelHold();
    const handleWindowPointerEnd = (event: globalThis.PointerEvent) => {
      if (sourceRef.current === 'pointer' && pointerIdRef.current === (event.pointerId ?? 0)) {
        cancelHold();
      }
    };
    const handleWindowPointerMove = (event: globalThis.PointerEvent) => {
      if (sourceRef.current !== 'pointer' || pointerIdRef.current !== (event.pointerId ?? 0)) return;
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) {
        cancelHold();
      }
    };
    const handleButtonPointerLeave = (event: globalThis.PointerEvent) => {
      if (sourceRef.current !== 'pointer' || pointerIdRef.current !== (event.pointerId ?? 0)) return;
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect || event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) {
        cancelHold();
      }
    };
    const handleLostPointerCapture = (event: globalThis.PointerEvent) => {
      if (sourceRef.current === 'pointer' && pointerIdRef.current === (event.pointerId ?? 0)) {
        cancelHold();
      }
    };
    const button = buttonRef.current;
    button?.addEventListener('lostpointercapture', handleLostPointerCapture);
    button?.addEventListener('pointerleave', handleButtonPointerLeave);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerEnd);
    return () => {
      button?.removeEventListener('lostpointercapture', handleLostPointerCapture);
      button?.removeEventListener('pointerleave', handleButtonPointerLeave);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      clearTimers();
      sourceRef.current = null;
      pointerIdRef.current = null;
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (sourceRef.current !== null || (event.button ?? 0) !== 0) return;
    const pointerId = event.pointerId ?? 0;
    startHold('pointer', pointerId);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat || sourceRef.current !== null) return;
    startHold('keyboard');
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && sourceRef.current === 'keyboard') {
      event.preventDefault();
      cancelHold();
    }
  };

  const isHolding = sourceRef.current !== null;
  const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1_000));
  const progress = Math.min(1, Math.max(0, (HOLD_DURATION_MS - remainingMs) / HOLD_DURATION_MS));

  return (
    <main className="parent-gate-screen">
      {onBack ? (
        <button
          aria-label="回森林地圖"
          className="parent-gate-back"
          data-target-size="48px"
          type="button"
          onClick={onBack}
        >
          ← 回森林地圖
        </button>
      ) : null}
      <section aria-labelledby="parent-gate-title" className="parent-gate-card">
        <span aria-hidden="true" className="parent-gate-sign">🌲</span>
        <h1 id="parent-gate-title">給家長的森林手冊</h1>
        <p>為避免孩子誤觸，請持續按住下方按鈕三秒。</p>
        <button
          aria-label="進入家長專區"
          className="parent-gate-button"
          data-target-size="48px"
          ref={buttonRef}
          type="button"
          style={{ '--gate-progress': `${progress * 360}deg` } as CSSProperties}
          onBlur={cancelHold}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onPointerDown={handlePointerDown}
        >
          <span aria-hidden="true">按住</span>
        </button>
        <p aria-live="polite" className="parent-gate-progress">
          {isHolding ? `請繼續按住，還有 ${remainingSeconds} 秒` : '請持續按住 3 秒'}
        </p>
      </section>
    </main>
  );
}
