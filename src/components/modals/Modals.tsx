import type { ReactNode } from 'react';
import { PET_CATALOG, PET_GACHA_COST } from '../../data/pets.ts';
import { confirmFloorMove } from '../../game/Engine.ts';
import { buyItem, claimChestReward, equipPet, rollPetGacha } from '../../game/HubActions.ts';
import { cancelFloorMove } from '../../game/InputManager.ts';
import { UISystem } from '../../game/UISystem.ts';
import { useGameStore } from '../../store/useGameStore.ts';

const BTN = 'retro-btn rounded px-4 py-2 text-xs sm:text-sm hover:text-white';
const close = () => UISystem.closeAllModals();

function Frame({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4 short:p-2" role="dialog" aria-modal="true" aria-label={label}>
      <div className={`retro-panel flex max-h-full w-full flex-col gap-3 rounded-lg p-5 short:gap-2 short:p-3 ${wide ? 'max-w-md' : 'max-w-sm text-center'}`}>
        <div className="hazard-bar h-2 w-full shrink-0 rounded-sm" />
        {children}
      </div>
    </div>
  );
}

function FloorModal() {
  const target = useGameStore(s => s.floorTarget);
  const boss = target === 0 ? '' : target % 10 === 0 ? '大ボス' : target % 5 === 0 ? '中ボス' : '';
  return (
    <Frame label="リフト">
      <h3 className="text-xl font-bold tracking-wider text-yellow-400">ELEVATOR // {target}F</h3>
      <p className="text-xs leading-relaxed text-gray-200 sm:text-sm">
        {target === 0 ? (
          <>拠点へ戻りますか？<br />持ち帰った工具はロッカーに預けられます。</>
        ) : (
          <>{target}Fへ昇りますか？{boss && <><br /><span className="text-rose-400">⚠ {boss}が待ち構えています。</span></>}</>
        )}
      </p>
      <div className="mt-1 flex items-center justify-center gap-3">
        <button className={`${BTN} text-gray-300`} onClick={cancelFloorMove}>まだ留まる</button>
        <button className={`${BTN} border-yellow-400! font-bold text-yellow-300`} onClick={confirmFloorMove}>{target === 0 ? '拠点へ戻る' : `${target}Fへ昇る`}</button>
      </div>
    </Frame>
  );
}

function ShopModal() {
  const items = useGameStore(s => s.shopItems);
  const gold = useGameStore(s => s.gold);
  return (
    <Frame label="自販機" wide>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold tracking-wider text-yellow-400">VENDING // 工具＆缶詰</h3>
        <span className="text-xs font-bold text-amber-300">{gold} SC</span>
      </div>
      <p className="text-[11px] text-gray-400 short:hidden">買った品は工具箱へ入ります。空きがなければ足元に出ます。</p>
      <div className="flex min-h-0 touch-pan-y flex-col gap-2 overflow-y-auto">
        {items.map(({ item, price, sold }, i) => (
          <div key={i} className="retro-panel flex items-center justify-between gap-2 rounded px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="text-xl">{item.icon}</span>
              <div>
                <div className={`text-xs font-bold rarity-${item.rarity}`}>{item.name}</div>
                <div className="text-[10px] text-gray-400">{item.affixes.length ? `[${item.affixes.join(' / ')}]` : item.desc}</div>
              </div>
            </div>
            <button
              className={`retro-btn shrink-0 rounded px-3 py-1.5 text-xs ${sold ? 'cursor-not-allowed opacity-40' : 'border-amber-400! text-amber-300'}`}
              disabled={sold}
              onClick={() => buyItem(i)}
            >
              {sold ? 'SOLD' : `${price} SC`}
            </button>
          </div>
        ))}
      </div>
      <button className={`${BTN} self-end text-gray-300`} onClick={close}>閉じる</button>
    </Frame>
  );
}

function PetModal() {
  const gold = useGameStore(s => s.gold);
  const owned = useGameStore(s => s.ownedPets);
  const levels = useGameStore(s => s.petLevels);
  const current = useGameStore(s => s.equippedPetId);
  return (
    <Frame label="ペット編成" wide>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold tracking-wider text-fuchsia-300">PET CAPSULE // ペット編成</h3>
        <span className="text-xs font-bold text-amber-300">{gold} SC</span>
      </div>
      <p className="text-[11px] text-gray-400 short:hidden">カプセルから新しいペットが出ます。同じペットが出るとレベルが上がります。</p>
      <div className="flex max-h-[320px] min-h-0 touch-pan-y flex-col gap-2 overflow-y-auto pr-1">
        {PET_CATALOG.map(def => {
          const has = owned.includes(def.id);
          const active = current === def.id;
          return (
            <div key={def.id} className={`retro-panel flex items-center justify-between gap-2 rounded px-3 py-2 ${active ? 'border-yellow-400!' : ''}`}>
              <div className="flex items-center gap-2.5">
                <span className={`text-2xl ${has ? '' : 'opacity-35 grayscale'}`}>{def.icon}</span>
                <div>
                  <div className={`text-xs font-bold ${has ? `rarity-${def.rarity}` : 'text-gray-500'}`}>
                    {has ? def.name : '？？？'}
                    {has && <span className="ml-1 text-yellow-300">Lv.{levels[def.id] ?? 1}</span>}
                  </div>
                  <div className="text-[10px] text-gray-400">{has ? def.desc : 'カプセルから出ます'}</div>
                </div>
              </div>
              <button
                className={`retro-btn shrink-0 rounded px-3 py-1.5 text-xs ${!has ? 'cursor-not-allowed opacity-40' : active ? 'border-yellow-400! text-yellow-300' : 'text-gray-200'}`}
                disabled={!has || active}
                onClick={() => equipPet(def.id)}
              >
                {!has ? '未所持' : active ? '同行中' : '連れていく'}
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-zinc-700 pt-2">
        <button className={`${BTN} border-yellow-400! font-bold text-yellow-300`} onClick={rollPetGacha}>
          🎰 カプセルを回す <span className="text-amber-300">({PET_GACHA_COST} SC)</span>
        </button>
        <button className={`${BTN} text-gray-300`} onClick={close}>閉じる</button>
      </div>
    </Frame>
  );
}

const REEL = {
  legend: 'border-yellow-400 legend-glow',
  unique: 'border-rose-500 unique-glow',
  rare: 'border-sky-400',
  common: 'border-zinc-400',
};

function ChestModal() {
  const chest = useGameStore(s => s.chest);
  if (!chest) return null;
  const { reward, rarity } = chest;
  return (
    <Frame label="ボス報酬">
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">{chest.isMajor ? 'ROYAL CHEST // 大ボス報酬' : 'TOOL CHEST // ボス報酬'}</h3>
      <div className={`mx-auto flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border-4 bg-zinc-900 ${rarity ? REEL[rarity] : 'border-zinc-500'}`}>
        <span className="text-4xl">{chest.icon}</span>
        <span className={`mt-1 text-[10px] font-bold ${rarity ? `rarity-${rarity}` : 'text-gray-400'}`}>{chest.badge}</span>
      </div>
      <div className={`min-h-6 text-base font-bold ${reward ? `rarity-${reward.rarity}` : 'text-gray-300'}`}>
        {reward ? `${reward.rarity === 'legend' ? '👑 ' : ''}${reward.name}` : '抽選中'}
      </div>
      <div className="min-h-8 text-xs text-gray-300">
        {reward && reward.affixes.length > 0 && <div>[{reward.affixes.join(' / ')}]</div>}
        {reward?.desc}
      </div>
      <button className={`${BTN} mx-auto border-yellow-400! font-bold text-yellow-300 ${chest.spinning ? 'invisible' : ''}`} onClick={claimChestReward}>
        受け取る
      </button>
    </Frame>
  );
}

export function Modals() {
  const modal = useGameStore(s => s.modal);
  if (modal === 'floor') return <FloorModal />;
  if (modal === 'shop') return <ShopModal />;
  if (modal === 'pet') return <PetModal />;
  if (modal === 'chest') return <ChestModal />;
  return null;
}
