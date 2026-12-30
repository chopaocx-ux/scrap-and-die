import { useState, type ReactNode } from 'react';
import { CANS } from '../../data/cans.ts';
import { BOSSES, ENEMIES } from '../../data/enemies.ts';
import { LEGENDARY_WEAPONS } from '../../data/legendaries.ts';
import { PET_CATALOG, PET_GACHA_COST } from '../../data/pets.ts';
import { WEAPON_TEMPLATES } from '../../data/weapons.ts';
import { confirmFloorMove, quitToTitle, toggleSound } from '../../game/Engine.ts';
import { buyItem, claimChestReward, equipPet, equipTestWeapon, rollPetGacha, sellItem } from '../../game/HubActions.ts';
import { ItemFactory } from '../../game/ItemFactory.ts';
import type { SlotSource, WeaponType } from '../../types/index.ts';
import { cancelFloorMove } from '../../game/InputManager.ts';
import { UISystem } from '../../game/UISystem.ts';
import { useGameStore } from '../../store/useGameStore.ts';

const BTN = 'retro-btn rounded px-4 py-2 text-xs sm:text-sm hover:text-white';
const close = () => UISystem.closeAllModals();

function Frame({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 short:p-2" role="dialog" aria-modal="true" aria-label={label}>
      <div className={`retro-panel flex max-h-full min-h-0 w-full flex-col gap-3 overflow-hidden rounded-lg p-5 short:gap-2 short:p-3 ${wide ? 'max-w-md' : 'max-w-sm text-center'}`}>
        <div className="hazard-bar h-2 w-full shrink-0 rounded-sm" />
        {children}
      </div>
    </div>
  );
}

function FloorModal() {
  const target = useGameStore(s => s.floorTarget);
  const boss = target <= 0 ? '' : target % 10 === 0 ? '大ボス' : target % 5 === 0 ? '中ボス' : '';
  const title = target < 0 ? 'TEST ROOM' : `ELEVATOR // ${target}F`;
  return (
    <Frame label="リフト">
      <h3 className="text-xl font-bold tracking-wider text-yellow-400">{title}</h3>
      <p className="text-xs leading-relaxed text-gray-200 sm:text-sm">
        {target === 0 ? (
          <>拠点へ戻りますか？<br />持ち帰った工具はロッカーに預けられます。</>
        ) : target < 0 ? (
          <>テストルームへ移動しますか？<br />進行度には入りません。</>
        ) : (
          <>{target}Fへ昇りますか？{boss && <><br /><span className="text-rose-400">⚠ {boss}が待ち構えています。</span></>}</>
        )}
      </p>
      <div className="mt-1 flex items-center justify-center gap-3">
        <button className={`${BTN} text-gray-300`} onClick={cancelFloorMove}>まだ留まる</button>
        <button className={`${BTN} border-yellow-400! font-bold text-yellow-300`} onClick={confirmFloorMove}>{target === 0 ? '拠点へ戻る' : target < 0 ? 'テストルームへ' : `${target}Fへ昇る`}</button>
      </div>
    </Frame>
  );
}

function RackModal() {
  const types = Object.keys(WEAPON_TEMPLATES) as WeaponType[];
  return (
    <Frame label="工具棚" wide>
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">TOOL RACK // 工具棚</h3>
      <p className="text-[11px] text-gray-400 short:hidden">選んだ工具を、いま選んでいる枠へ入れます。</p>
      <div className="flex max-h-[320px] min-h-0 touch-pan-y flex-col gap-2 overflow-y-auto pr-1">
        {types.map(type => {
          const tpl = WEAPON_TEMPLATES[type];
          return (
            <button key={type} className="retro-panel flex items-center gap-2 rounded px-3 py-2 text-left hover:border-yellow-400" onClick={() => equipTestWeapon(type)}>
              <span className="text-xl">{tpl.icon}</span>
              <div>
                <div className="text-xs font-bold text-yellow-200">{tpl.baseName}</div>
                <div className="text-[10px] text-gray-400">{tpl.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
      <button className={`${BTN} self-end text-gray-300`} onClick={close}>閉じる</button>
    </Frame>
  );
}

function ShopModal() {
  const items = useGameStore(s => s.shopItems);
  const gold = useGameStore(s => s.gold);
  const hotbar = useGameStore(s => s.hotbar);
  const bag = useGameStore(s => s.bag);
  const storage = useGameStore(s => s.storage);
  const sellRows = (
    [
      ['hotbar', hotbar],
      ['bag', bag],
      ['storage', storage],
    ] as const
  ).flatMap(([source, list]) => list.flatMap((item, index) => (item ? [{ source: source as SlotSource, index, item }] : [])));
  return (
    <Frame label="自販機" wide>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold tracking-wider text-yellow-400">VENDING // 工具＆缶詰</h3>
        <span className="text-xs font-bold text-amber-300">{gold} SC</span>
      </div>
      <p className="text-[11px] text-gray-400 short:hidden">買った品は工具箱へ入ります。空きがなければ足元に出ます。不要な品は売れます。</p>
      <div className="flex min-h-0 flex-1 touch-pan-y flex-col gap-2 overflow-y-auto pr-1">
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
        <h4 className="mt-1 border-t border-zinc-700 pt-2 text-xs font-bold text-amber-200">売る</h4>
        {sellRows.length === 0 ? (
          <p className="text-[11px] text-gray-400">売れる品がありません</p>
        ) : sellRows.map(({ source, index, item }) => (
          <div key={`${source}:${index}`} className="retro-panel flex items-center justify-between gap-2 rounded px-3 py-1.5">
            <div className="min-w-0">
              <div className={`truncate text-xs font-bold rarity-${item.rarity}`}>{item.icon} {item.name}</div>
              <div className="text-[10px] text-gray-400">{source === 'storage' ? 'ロッカー' : source === 'hotbar' ? '装備中' : '工具箱'}</div>
            </div>
            <button className="retro-btn shrink-0 rounded px-3 py-1.5 text-xs text-amber-300" onClick={() => sellItem(source, index)}>
              {ItemFactory.sellPrice(item)} SC
            </button>
          </div>
        ))}
      </div>
      <button className={`${BTN} shrink-0 self-end text-gray-300`} onClick={close}>閉じる</button>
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
        <div className={`retro-panel flex items-center justify-between gap-2 rounded px-3 py-2 ${current === '' ? 'border-yellow-400!' : ''}`}>
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">—</span>
            <div>
              <div className="text-xs font-bold text-gray-200">同行しない</div>
              <div className="text-[10px] text-gray-400">ペットなしで潜る</div>
            </div>
          </div>
          <button
            className={`retro-btn shrink-0 rounded px-3 py-1.5 text-xs ${current === '' ? 'border-yellow-400! text-yellow-300' : 'text-gray-200'}`}
            disabled={current === ''}
            onClick={() => equipPet('')}
          >
            {current === '' ? '選択中' : '外す'}
          </button>
        </div>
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

function MenuModal() {
  const soundOn = useGameStore(s => s.soundOn);
  const [confirm, setConfirm] = useState(false);
  return (
    <Frame label="メニュー">
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">MENU</h3>
      {confirm ? (
        <>
          <p className="text-xs leading-relaxed text-gray-200 sm:text-sm">タイトルに戻りますか？<br />今回の探索は終わります。ロッカーとペットは残ります。</p>
          <div className="flex items-center justify-center gap-3">
            <button className={`${BTN} text-gray-300`} onClick={() => setConfirm(false)}>やめる</button>
            <button className={`${BTN} border-yellow-400! font-bold text-yellow-300`} onClick={quitToTitle}>戻る</button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <button className={`${BTN} text-gray-200`} onClick={toggleSound} aria-pressed={soundOn}>
            サウンド {soundOn ? 'ON' : 'OFF'}
          </button>
          <button className={`${BTN} text-gray-200`} onClick={() => UISystem.openModal('codex')}>図鑑</button>
          <button className={`${BTN} text-gray-200`} onClick={() => setConfirm(true)}>タイトルに戻る</button>
          <button className={`${BTN} text-gray-300`} onClick={close}>閉じる</button>
        </div>
      )}
    </Frame>
  );
}

function CodexModal() {
  const seenEnemies = useGameStore(s => s.seenEnemies);
  const seenWeapons = useGameStore(s => s.seenWeapons);
  const seenCans = useGameStore(s => s.seenCans);
  const ownedPets = useGameStore(s => s.ownedPets);
  const enemies = [
    ...Object.entries(ENEMIES).map(([id, e]) => ({ id, name: e.name, desc: e.desc })),
    { id: 'midBoss', name: BOSSES.mid.name, desc: BOSSES.mid.desc },
    { id: 'majorBoss', name: BOSSES.major.name, desc: BOSSES.major.desc },
  ];
  const weapons = [
    ...Object.entries(WEAPON_TEMPLATES).map(([id, w]) => ({ id, icon: w.icon, name: w.baseName, desc: w.desc })),
    ...LEGENDARY_WEAPONS.map(w => ({ id: `legend:${w.name}`, icon: w.icon, name: w.name, desc: w.desc })),
  ];
  return (
    <Frame label="図鑑" wide>
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">CODEX // 図鑑</h3>
      <p className="text-[11px] text-gray-400 short:hidden">倒した敵と、手にした工具・缶詰が記録されます。開いている間は時間が止まります。</p>
      <div className="flex max-h-[320px] min-h-0 touch-pan-y flex-col gap-3 overflow-y-auto pr-1 text-left short:max-h-[240px]">
        <section>
          <h4 className="mb-1 text-xs font-bold text-rose-300">敵</h4>
          <div className="flex flex-col gap-1.5">
            {enemies.map(e => {
              const known = seenEnemies.includes(e.id);
              return (
                <div key={e.id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? e.name : '？？？'}</div>
                  <div className="text-[10px] text-gray-400">{known ? e.desc : 'まだ倒していない'}</div>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h4 className="mb-1 text-xs font-bold text-lime-300">工具</h4>
          <div className="flex flex-col gap-1.5">
            {weapons.map(w => {
              const known = seenWeapons.includes(w.id);
              return (
                <div key={w.id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? `${w.icon} ${w.name}` : '？？？'}</div>
                  <div className="text-[10px] text-gray-400">{known ? w.desc : 'まだ手にしていない'}</div>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h4 className="mb-1 text-xs font-bold text-cyan-300">缶詰</h4>
          <div className="flex flex-col gap-1.5">
            {Object.entries(CANS).map(([id, c]) => {
              const known = seenCans.includes(id);
              return (
                <div key={id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? c.name : '？？？'}</div>
                  <div className="text-[10px] text-gray-400">{known ? c.desc : 'まだ手にしていない'}</div>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h4 className="mb-1 text-xs font-bold text-fuchsia-300">ペット</h4>
          <div className="flex flex-col gap-1.5">
            {PET_CATALOG.map(p => {
              const known = ownedPets.includes(p.id);
              return (
                <div key={p.id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? `${p.icon} ${p.name}` : '？？？'}</div>
                  <div className="text-[10px] text-gray-400">{known ? p.desc : 'カプセルから出ます'}</div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <button className={`${BTN} self-end text-gray-300`} onClick={close}>閉じる</button>
    </Frame>
  );
}

export function Modals() {
  const modal = useGameStore(s => s.modal);
  if (modal === 'floor') return <FloorModal />;
  if (modal === 'shop') return <ShopModal />;
  if (modal === 'pet') return <PetModal />;
  if (modal === 'chest') return <ChestModal />;
  if (modal === 'menu') return <MenuModal />;
  if (modal === 'rack') return <RackModal />;
  if (modal === 'codex') return <CodexModal />;
  return null;
}
