import { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore.ts';
import { Slot } from './Slot.tsx';

const NAME_MS = 2500;

function Cooldown({ index }: { index: number }) {
  const pct = useGameStore(s => s.cds[index] ?? 0);
  return <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${pct}%` }} />;
}

export function Hotbar() {
  const active = useGameStore(s => s.activeSlot);
  const item = useGameStore(s => s.hotbar[s.activeSlot]);
  const key = `${active}:${item?.id ?? ''}`;
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const showName = hiddenFor !== key;

  useEffect(() => {
    const id = setTimeout(() => setHiddenFor(key), NAME_MS);
    return () => clearTimeout(id);
  }, [key]);

  return (
    <div className="!pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-1.5 p-2 sm:p-3 short:items-start short:gap-1 short:p-2 short:pl-3">
      <div className={`retro-panel flex items-center gap-2 rounded px-3 py-0.5 text-[11px] text-gray-200 transition-opacity duration-300 sm:text-xs ${showName ? 'opacity-100' : 'opacity-0'}`}>
        {item ? (
          <>
            <span className={`font-bold rarity-${item.rarity}`}>{item.icon} {item.name}</span>
            {item.category === 'weapon' && item.affixes.length > 0 && <span className="text-lime-300">[{item.affixes.join(' / ')}]</span>}
          </>
        ) : (
          <span className="text-gray-400">空き（工具をドラッグして装備）</span>
        )}
      </div>
      <div className="retro-panel pointer-events-auto flex items-center gap-1.5 rounded-lg px-2.5 py-2 sm:gap-2 short:py-1.5">
        {[0, 1, 2, 3].map(i => (
          <Slot key={i} source="hotbar" index={i} className={`h-12 w-12 sm:h-14 sm:w-14 short:h-11 short:w-11 ${i === active ? 'slot-active' : ''}`}>
            <span className="absolute top-0.5 left-1 text-[9px] text-gray-400">{i + 1}</span>
            <Cooldown index={i} />
          </Slot>
        ))}
      </div>
    </div>
  );
}
