import { AffixList, ItemIcon } from './ItemIcon.tsx';
import { useEffect, useState } from 'react';
import { getPetDef } from '../data/pets.ts';
import { openPetFromHud } from '../game/Engine.ts';
import { useGameStore } from '../store/useGameStore.ts';
import { Slot } from './Slot.tsx';

const NAME_MS = 2500;

function Cooldown({ index }: { index: number }) {
  const pct = useGameStore(s => s.cds[index] ?? 0);
  return <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${pct}%` }} />;
}

/** ペットに持たせる工具の枠 */
function PetSlot() {
  const pet = useGameStore(s => s.equippedPetId);
  const held = useGameStore(s => !!s.petSlot[0]);
  const pct = useGameStore(s => s.petCd);
  const ready = useGameStore(s => s.drag?.item.category === 'weapon');
  if (!pet) return null;
  return (
    <div className="retro-panel pointer-events-auto flex items-center gap-1 rounded-lg border-fuchsia-500/70! py-2 pr-2 pl-1 short:py-1.5">
      <button className="flex w-9 cursor-pointer flex-col items-center text-lg leading-none short:w-8 short:text-base" onClick={openPetFromHud} aria-label="ペットの工具">
        <ItemIcon icon={getPetDef(pet).icon} big />
        <span className="mt-0.5 text-[9px] font-bold text-fuchsia-300">ペット</span>
      </button>
      <Slot source="petSlot" index={0} className={`h-12 w-12 sm:h-14 sm:w-14 short:h-11 short:w-11 ${ready ? 'outline-2 outline-fuchsia-400' : ''}`}>
        {!held && <span className="pointer-events-none text-center text-[9px] leading-tight text-fuchsia-200/80">工具を<br />渡す</span>}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${pct}%` }} />
      </Slot>
    </div>
  );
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
      <div className={`retro-panel flex max-w-full flex-wrap items-center justify-center gap-x-2 rounded px-3 py-0.5 short:max-w-[60%] short:justify-start text-[11px] text-gray-200 transition-opacity duration-300 sm:text-xs ${showName ? 'opacity-100' : 'opacity-0'}`}>
        {item ? (
          <>
            <span className={`font-bold rarity-${item.rarity}`}><ItemIcon icon={item.icon} /> {item.name}</span>
            {item.category === 'weapon' && item.affixes.length > 0 && <AffixList item={item} />}
          </>
        ) : (
          <span className="text-gray-400">空き（工具をドラッグして装備）</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <div className="retro-panel pointer-events-auto flex items-center gap-1.5 rounded-lg px-2.5 py-2 sm:gap-2 short:py-1.5">
          {[0, 1, 2, 3].map(i => (
            <Slot key={i} source="hotbar" index={i} className={`h-12 w-12 sm:h-14 sm:w-14 short:h-11 short:w-11 ${i === active ? 'slot-active' : ''}`}>
              <span className="absolute top-0.5 left-1 text-[9px] text-gray-400">{i + 1}</span>
              <Cooldown index={i} />
            </Slot>
          ))}
        </div>
        <PetSlot />
      </div>
    </div>
  );
}
