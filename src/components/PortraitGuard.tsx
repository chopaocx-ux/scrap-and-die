import { useEffect, useState } from 'react';
import { state } from '../game/state.ts';

/** スマホ・タブレットの縦持ち中はゲームを止めて横向きを促す */
export function PortraitGuard() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    const sync = () => {
      state.paused = mq.matches;
      setPortrait(mq.matches);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (!portrait) return null;
  return (
    <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#0b0b0d] p-6 text-center" role="alert">
      <span className="rotate-90 text-6xl">📱</span>
      <p className="text-lg text-yellow-400">画面を横向きにしてください</p>
    </div>
  );
}
