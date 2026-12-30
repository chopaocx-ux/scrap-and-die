import { ItemIcon } from './ItemIcon.tsx';
import { getInteraction } from '../game/HubActions.ts';
import { skillPad } from '../game/InputManager.ts';
import { useGameStore } from '../store/useGameStore.ts';

/** 左手の仮想スティック。入力は InputManager が受け、ここは表示だけ */
function Stick() {
  const stick = useGameStore(s => s.stick);
  if (!stick) return null;
  return (
    <div className="pointer-events-none fixed z-10 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-400/50 bg-black/30" style={{ left: stick.ox, top: stick.oy }}>
      <div
        className="absolute top-1/2 left-1/2 h-11 w-11 rounded-full bg-yellow-400/70"
        style={{ transform: `translate(calc(-50% + ${stick.x}px), calc(-50% + ${stick.y}px))` }}
      />
    </div>
  );
}

export function TouchControls() {
  const item = useGameStore(s => s.hotbar[s.activeSlot]);
  const cd = useGameStore(s => s.cds[s.activeSlot] ?? 0);
  const action = useGameStore(s => s.action);
  const bagOpen = useGameStore(s => s.bagOpen);

  return (
    <>
      <Stick />
      {/* 工具箱と重ならない位置に置く。スマホで工具箱を開いている間は隠す */}
      <div className={`!pointer-events-none absolute right-52 bottom-6 z-10 flex flex-col items-center gap-3 short:right-4 short:bottom-16 short:gap-2 ${bagOpen ? 'short:hidden' : ''}`}>
        <button
          className={`retro-btn pointer-events-auto h-11 rounded-full px-5 text-sm font-bold text-lime-300 ${action ? '' : 'invisible'}`}
          onClick={() => getInteraction(true)?.run()}
        >
          {action ?? '拾う'}
        </button>
        <button
          className="pointer-events-auto relative flex h-24 w-24 touch-none flex-col items-center justify-center overflow-hidden rounded-full border-4 border-yellow-400/80 bg-black/50 text-3xl short:h-32 short:w-32 short:text-4xl"
          data-touch-owned=""
          aria-label={item?.category === 'consumable' ? '食べる' : '工具スキル'}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            skillPad.down(e.nativeEvent);
          }}
          onPointerMove={e => skillPad.move(e.nativeEvent)}
          onPointerUp={e => skillPad.up(e.nativeEvent)}
          onPointerCancel={() => skillPad.cancel()}
        >
          <span className="leading-none"><ItemIcon icon={item?.icon ?? '－'} /></span>
          <span className="mt-1 text-[10px] text-yellow-300">{item?.category === 'consumable' ? '食べる' : 'スキル'}</span>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${cd}%` }} />
        </button>
      </div>
    </>
  );
}
