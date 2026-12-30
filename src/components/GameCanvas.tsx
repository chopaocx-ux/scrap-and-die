import { useEffect, useRef } from 'react';
import { mountEngine } from '../game/Engine.ts';

export function GameCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountEngine(ref.current!), []);
  return <canvas ref={ref} className="h-full w-full cursor-crosshair touch-none" />;
}
