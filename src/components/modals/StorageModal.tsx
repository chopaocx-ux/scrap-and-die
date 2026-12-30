import { sortStorage, storeAllFromBag, transferStorage } from '../../game/HubActions.ts';
import { UISystem } from '../../game/UISystem.ts';
import { useGameStore } from '../../store/useGameStore.ts';
import type { SlotSource } from '../../types/index.ts';
import { AffixList, ItemIcon } from '../ItemIcon.tsx';
import { Slot } from '../Slot.tsx';

const SIZE = 'h-14 w-14 short:h-10 short:w-10';
const SMALL = 'retro-btn rounded px-3 py-1.5 text-xs text-gray-200 disabled:opacity-40 short:py-1';

function Cell({ source, index }: { source: SlotSource; index: number }) {
  const picked = useGameStore(s => s.storagePick?.source === source && s.storagePick.index === index && !!s[source][index]);
  return <Slot source={source} index={index} className={`${SIZE} ${picked ? 'slot-active' : ''}`} />;
}

function Heading({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs short:mb-1">
      <span className="font-bold text-gray-200">{title}</span>
      {note && <span className="text-[11px] text-gray-400">{note}</span>}
    </div>
  );
}

function Detail() {
  const pick = useGameStore(s => s.storagePick);
  const item = useGameStore(s => (s.storagePick ? s[s.storagePick.source][s.storagePick.index] : null));
  const touch = useGameStore(s => s.touch);
  return (
    <div className="retro-panel flex min-h-[104px] flex-col justify-center gap-1.5 rounded-md p-2.5 short:min-h-[76px] short:gap-1 short:p-2">
      {pick && item ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className={`min-w-0 text-sm leading-tight font-bold rarity-${item.rarity}`}><ItemIcon icon={item.icon} /> {item.name}</span>
            <button className="retro-btn shrink-0 rounded border-sky-400! px-3 py-1 text-xs font-bold text-sky-300" onClick={() => transferStorage(pick.source, pick.index)}>
              {pick.source === 'storage' ? '取り出す' : '預ける'}
            </button>
          </div>
          <div className="max-h-20 touch-pan-y overflow-y-auto text-[11px] leading-snug text-gray-300 short:max-h-10">
            {item.affixes.length > 0 && <div><AffixList item={item} /></div>}
            {item.desc}
          </div>
        </>
      ) : (
        <p className="text-center text-[11px] leading-relaxed text-gray-400">
          ドラッグで移動できます<br />{touch ? '2回タップ' : '右クリック'}ですぐに出し入れ
        </p>
      )}
    </div>
  );
}

export function StorageModal() {
  const size = useGameStore(s => s.storage.length);
  const used = useGameStore(s => s.storage.filter(Boolean).length);
  const bagUsed = useGameStore(s => s.bag.filter(Boolean).length);
  const hasPet = useGameStore(s => !!s.equippedPetId);
  const petHeld = useGameStore(s => !!s.petSlot[0]);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 short:p-2" role="dialog" aria-modal="true" aria-label="保管ロッカー">
      <div className="retro-panel flex max-h-full max-w-full flex-col gap-3 overflow-hidden rounded-lg p-5 short:gap-2 short:p-3">
        <div className="hazard-bar h-2 w-full shrink-0 rounded-sm short:hidden" />
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-lg font-bold tracking-wider text-sky-300 short:text-base">LOCKER // 保管ロッカー</h3>
          <span className="text-[11px] text-gray-400">預けた物は死んでも残ります</span>
        </div>

        <div className="flex min-h-0 gap-6 short:gap-4">
          <section className="flex min-h-0 flex-col">
            <Heading title="ロッカー" note={`${used}/${size}`} />
            <div className="grid min-h-0 touch-pan-y grid-cols-6 gap-1.5 overflow-y-auto short:gap-1">
              {Array.from({ length: size }, (_, i) => <Cell key={i} source="storage" index={i} />)}
            </div>
            <div className="mt-2 flex gap-2 short:mt-1.5">
              <button className={SMALL} disabled={!used} onClick={sortStorage}>整頓</button>
              <button className={SMALL} disabled={!bagUsed || used >= size} onClick={storeAllFromBag}>工具箱をすべて預ける</button>
            </div>
          </section>

          <section className="flex w-[304px] flex-col gap-3 short:w-[260px] short:gap-2">
            <div>
              <Heading title="装備" note={hasPet && petHeld ? '右端はペット' : undefined} />
              <div className="flex gap-1.5 short:gap-1">
                {[0, 1, 2, 3].map(i => <Cell key={i} source="hotbar" index={i} />)}
                {hasPet && <div className="relative ml-auto rounded-md outline-2 outline-fuchsia-500/70"><Cell source="petSlot" index={0} />{!petHeld && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] text-fuchsia-300">ペット</span>}</div>}
              </div>
            </div>
            <div>
              <Heading title="工具箱" note={`${bagUsed}/9`} />
              <div className="flex flex-wrap gap-1.5 short:gap-1">
                {Array.from({ length: 9 }, (_, i) => <Cell key={i} source="bag" index={i} />)}
              </div>
            </div>
            <Detail />
            <button className="retro-btn mt-auto self-end rounded px-4 py-2 text-sm text-gray-300 hover:text-white short:py-1 short:text-xs" onClick={() => UISystem.closeAllModals()}>閉じる</button>
          </section>
        </div>
      </div>
    </div>
  );
}
