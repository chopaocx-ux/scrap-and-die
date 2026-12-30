import { useGameStore } from '../store/useGameStore.ts';
import { Slot } from './Slot.tsx';

function Grid({ source, title, note, className }: { source: 'bag' | 'storage'; title: string; note: string; className: string }) {
  return (
    <div className={`retro-panel absolute bottom-2 z-20 flex flex-col gap-1.5 rounded-lg p-2 sm:bottom-3 ${className}`}>
      <div className="hazard-bar h-1 w-full rounded-sm opacity-85" />
      <div className="flex items-center justify-between gap-2 px-0.5 text-[11px]">
        {title}
        <span className="text-[10px] text-gray-400">{note}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 9 }, (_, i) => (
          <Slot key={i} source={source} index={i} className="h-12 w-12 short:h-11 short:w-11" />
        ))}
      </div>
    </div>
  );
}

/** 3×3の工具箱と、拠点だけで開く保管ロッカー。スマホ横画面ではトグルで開閉する */
export function InventoryGrid() {
  const atHub = useGameStore(s => s.floor === 0 && s.mode === 'play');
  const open = useGameStore(s => s.bagOpen);
  const touch = useGameStore(s => s.touch);
  const empty = useGameStore(s => s.bag.filter(i => !i).length);
  const shortHide = open ? '' : 'short:hidden';

  return (
    <>
      <Grid source="bag" title="工具箱" note={touch ? '缶:2回タップ' : '缶:右クリック / Q'} className={`right-2 sm:right-3 short:bottom-14 ${shortHide}`} />
      {atHub && <Grid source="storage" title="保管ロッカー" note="死亡時も保持" className={`left-2 sm:left-3 ${shortHide}`} />}
      <button
        className="retro-btn absolute right-2 bottom-2 z-20 hidden h-10 items-center gap-1.5 rounded-md px-3 text-xs short:flex"
        aria-expanded={open}
        onClick={() => useGameStore.setState({ bagOpen: !open })}
      >
        🧰 {open ? '閉じる' : '工具箱'}
        <span className="rounded bg-yellow-400 px-1 text-[10px] font-bold text-black">空き{empty}</span>
      </button>
    </>
  );
}
