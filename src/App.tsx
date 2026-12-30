import { GameCanvas } from './components/GameCanvas.tsx';
import { GameFrame } from './components/GameFrame.tsx';
import { Hotbar } from './components/Hotbar.tsx';
import { HudTop } from './components/HudTop.tsx';
import { InventoryGrid } from './components/InventoryGrid.tsx';
import { Modals } from './components/modals/Modals.tsx';
import { DragGhost, Toasts, Tooltip, ZoomGuard } from './components/Overlays.tsx';
import { PortraitGuard } from './components/PortraitGuard.tsx';
import { GameOverScreen, TitleScreen } from './components/Screens.tsx';
import { TouchControls } from './components/TouchControls.tsx';
import { useGameStore } from './store/useGameStore.ts';

export default function App() {
  const mode = useGameStore(s => s.mode);
  const touch = useGameStore(s => s.touch);
  return (
    <>
      <GameFrame>
        <GameCanvas />
        {mode !== 'title' && (
          <div className="safe-area">
            <HudTop />
            <Hotbar />
            <InventoryGrid />
            {touch && <TouchControls />}
          </div>
        )}
        {/* タイトルから開く図鑑や確認画面が手前に来るよう、先に置く */}
        {mode === 'title' && <TitleScreen />}
        <Modals />
        {mode === 'gameover' && <GameOverScreen />}
        <Toasts />
      </GameFrame>
      <Tooltip />
      <DragGhost />
      <PortraitGuard />
      <ZoomGuard />
    </>
  );
}
