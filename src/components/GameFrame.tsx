import { useEffect, useState, type ReactNode } from 'react';
import { FRAME_H, FRAME_W } from '../game/constants.ts';
import { frameScale } from '../game/view.ts';
import { useGameStore } from '../store/useGameStore.ts';

const measure = () => ({
  w: window.innerWidth,
  h: window.innerHeight,
  coarse: window.matchMedia('(pointer: coarse)').matches,
});

/** PCでは固定サイズの枠にゲームを収め、スマホでは全画面に広げる */
export function GameFrame({ children }: { children: ReactNode }) {
  const touch = useGameStore(s => s.touch);
  const [view, setView] = useState(measure);

  useEffect(() => {
    const sync = () => setView(measure());
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // 高さ500px以下はスマホ向けの配置（short:）になるので全画面のまま
  const framed = !touch && !view.coarse && view.h > 500;
  const scale = framed ? frameScale(view.w, view.h) : 1;

  return (
    <div className={framed ? 'game-stage' : 'absolute inset-0'}>
      <div
        className={framed ? 'game-bezel' : 'absolute inset-0'}
        style={framed ? { width: FRAME_W * scale, height: FRAME_H * scale } : undefined}
      >
        <div
          className="absolute top-0 left-0 overflow-hidden"
          data-framed={framed ? '' : undefined}
          style={framed
            ? { width: FRAME_W, height: FRAME_H, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: '0 0' }
            : { width: '100%', height: '100%' }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
