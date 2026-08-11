import { useEffect, useRef, useState } from 'react';

interface RestReminderProps {
  readonly minutes: 0 | 15;
  readonly active: boolean;
  readonly onTakeBreak: () => void;
}

export function RestReminder({ minutes, active, onTakeBreak }: RestReminderProps) {
  const enabled = minutes === 15;
  const interval = minutes * 60_000;
  const [visible, setVisible] = useState(() => (
    typeof document === 'undefined' || document.visibilityState === 'visible'
  ));
  const [showing, setShowing] = useState(false);
  const accumulatedRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    const updateVisibility = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  useEffect(() => {
    if (enabled) return;
    accumulatedRef.current = 0;
    setShowing(false);
  }, [enabled]);

  const running = enabled && active && visible && !showing;
  useEffect(() => {
    if (!running) return undefined;
    const remaining = Math.max(0, interval - accumulatedRef.current);
    startedAtRef.current = Date.now();
    const timeout = window.setTimeout(() => {
      startedAtRef.current = null;
      accumulatedRef.current = interval;
      setShowing(true);
    }, remaining);

    return () => {
      window.clearTimeout(timeout);
      if (startedAtRef.current === null) return;
      const elapsed = Math.max(0, Date.now() - startedAtRef.current);
      accumulatedRef.current = Math.min(interval, accumulatedRef.current + elapsed);
      startedAtRef.current = null;
    };
  }, [interval, running]);

  if (!enabled || !showing) return null;

  const reset = () => {
    accumulatedRef.current = 0;
    setShowing(false);
  };

  return (
    <section
      aria-labelledby="rest-reminder-title"
      aria-modal="true"
      className="rest-reminder-layer"
      role="dialog"
    >
      <div className="rest-reminder-card">
        <span aria-hidden="true" className="rest-reminder-rabbit">🐰</span>
        <h2 id="rest-reminder-title">休息提醒</h2>
        <p>玩得很專心！讓眼睛看看遠方、身體伸伸懶腰。</p>
        <div>
          <button
            type="button"
            onClick={() => {
              reset();
              onTakeBreak();
            }}
          >
            休息一下
          </button>
          <button type="button" onClick={reset}>再玩一小局</button>
        </div>
      </div>
    </section>
  );
}
