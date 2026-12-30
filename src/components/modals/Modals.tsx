import { AffixList, ItemIcon } from '../ItemIcon.tsx';
import { AFFIXES, AFFIX_POOL, affixColor } from '../../data/affixes.ts';
import { DROPS, dropSources } from '../../data/drops.ts';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { CANS, canIcon } from '../../data/cans.ts';
import { BOSSES } from '../../data/bosses.ts';
import { ENEMIES, FAMILIES, FAMILY_NAMES } from '../../data/enemies.ts';
import { LEGENDARY_WEAPONS } from '../../data/legendaries.ts';
import { PET_CATALOG, PET_GACHA_COST, getPetDef } from '../../data/pets.ts';
import { WEAPON_TEMPLATES } from '../../data/weapons.ts';
import { PC_HELP, TOUCH_HELP } from '../../data/help.ts';
import { floorBand, startFloors } from '../../data/floors.ts';
import { StorageModal } from './StorageModal.tsx';
import { confirmFloorMove, quitToTitle, resetSaveData, selectStartFloor, setVolume } from '../../game/Engine.ts';
import { buyItem, claimChestReward, equipPet, equipTestWeapon, givePetWeapon, rollPetGacha, sellItem, takePetWeapon } from '../../game/HubActions.ts';
import { ItemFactory } from '../../game/ItemFactory.ts';
import type { AffixId, BossKind, CanType, EnemyKind, Item, SlotSource, VolumeKind, WeaponType } from '../../types/index.ts';
import { cancelFloorMove } from '../../game/InputManager.ts';
import { UISystem } from '../../game/UISystem.ts';
import { useGameStore } from '../../store/useGameStore.ts';

const BTN = 'retro-btn rounded px-4 py-2 text-xs sm:text-sm hover:text-white';
const close = () => UISystem.closeAllModals();

function Frame({ label, wide, roomy, children }: { label: string; wide?: boolean; roomy?: boolean; children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 short:p-2" role="dialog" aria-modal="true" aria-label={label}>
      <div className={`retro-panel flex max-h-full min-h-0 w-full flex-col gap-3 overflow-hidden rounded-lg p-5 short:gap-2 short:p-3 ${wide ? 'max-w-md' : 'max-w-sm text-center'} ${roomy ? 'short:max-w-2xl' : ''}`}>
        <div className="hazard-bar h-2 w-full shrink-0 rounded-sm" />
        {children}
      </div>
    </div>
  );
}

/** 拠点のリフト。倒した大ボスの次の階から始められる */
function StartFloorPicker({ target, cleared }: { target: number; cleared: number }) {
  const floors = startFloors(cleared);
  return (
    <>
      <p className="text-xs text-gray-200 sm:text-sm">行き先を選んでください</p>
      <div className="grid max-h-[280px] min-h-0 touch-pan-y grid-cols-2 gap-1.5 overflow-y-auto p-0.5" role="radiogroup" aria-label="行き先">
        {floors.map(f => (
          <button
            key={f}
            role="radio"
            aria-checked={f === target}
            className={`retro-btn rounded px-2 py-2 short:py-1 ${f === target ? 'border-yellow-400! text-yellow-300' : 'text-gray-300'}`}
            onClick={() => selectStartFloor(f)}
          >
            <span className="block text-base font-bold">{f}F</span>
            <span className="block text-[10px] text-gray-400">{floorBand(f).name}</span>
          </button>
        ))}
        <div className="flex flex-col justify-center rounded border-2 border-dashed border-zinc-700 px-2 py-2 text-zinc-500 short:py-1">
          <span className="text-base font-bold">{cleared + 11}F</span>
          <span className="text-[10px]">{cleared + 10}Fの大ボス撃破で解放</span>
        </div>
      </div>
    </>
  );
}

function FloorModal() {
  const target = useGameStore(s => s.floorTarget);
  const atHub = useGameStore(s => s.floor === 0);
  const cleared = useGameStore(s => s.clearedBoss);
  const picking = atHub && target > 0 && cleared > 0;
  const boss = target <= 0 ? '' : target % 10 === 0 ? '大ボス' : target % 5 === 0 ? '中ボス' : '';
  const title = target < 0 ? 'TEST ROOM' : `ELEVATOR // ${target}F`;
  return (
    <Frame label="リフト">
      <h3 className="text-xl font-bold tracking-wider text-yellow-400">{title}</h3>
      {picking ? <StartFloorPicker target={target} cleared={cleared} /> : (
      <p className="text-xs leading-relaxed text-gray-200 sm:text-sm">
        {target === 0 ? (
          <>拠点へ戻りますか？<br />持ち帰った工具はロッカーに預けられます。</>
        ) : target < 0 ? (
          <>テストルームへ移動しますか？<br />進行度には入りません。</>
        ) : (
          <>{target}Fへ昇りますか？{boss && <><br /><span className="text-rose-400">⚠ {boss}が待ち構えています。</span></>}
            {atHub && <><br /><span className="text-[11px] text-gray-400">10Fの大ボスを倒すと、11Fから始められます</span></>}</>
        )}
      </p>
      )}
      <div className="mt-1 flex items-center justify-center gap-3">
        <button className={`${BTN} text-gray-300`} onClick={cancelFloorMove}>まだ留まる</button>
        <button className={`${BTN} border-yellow-400! font-bold text-yellow-300`} onClick={confirmFloorMove}>{target === 0 ? '拠点へ戻る' : target < 0 ? 'テストルームへ' : `${target}Fへ昇る`}</button>
      </div>
    </Frame>
  );
}

function RackModal() {
  const types = Object.keys(WEAPON_TEMPLATES) as WeaponType[];
  const [slots, setSlots] = useState(0);
  const hasPet = useGameStore(s => !!s.equippedPetId);
  const [toPet, setToPet] = useState(false);
  return (
    <Frame label="工具棚" wide>
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">TOOL RACK // 工具棚</h3>
      <p className="text-[11px] text-gray-400 short:hidden">{toPet ? '選んだ工具をペットに持たせます。' : '選んだ工具を、いま選んでいる枠へ入れます。'}</p>
      <div className="flex shrink-0 items-center gap-1 text-[11px] text-gray-300" role="group" aria-label="特性の数">
        <span className="mr-1">特性</span>
        {[0, 1, 2, 3, 4, 5].map(n => (
          <button key={n} aria-pressed={slots === n} className={`retro-btn rounded px-2 py-0.5 ${slots === n ? 'border-yellow-400! text-yellow-300' : 'text-gray-400'}`} onClick={() => setSlots(n)}>{n}</button>
        ))}
        {hasPet && <button aria-pressed={toPet} className={`retro-btn ml-auto rounded px-2 py-0.5 ${toPet ? 'border-fuchsia-400! text-fuchsia-300' : 'text-gray-400'}`} onClick={() => setToPet(!toPet)}>ペットに持たせる</button>}
      </div>
      <div className="grid max-h-[320px] min-h-0 touch-pan-y grid-cols-2 gap-1.5 overflow-y-auto pr-1">
        {types.map(type => {
          const tpl = WEAPON_TEMPLATES[type];
          return (
            <button key={type} className="retro-panel flex items-center gap-2 rounded px-2 py-1.5 text-left hover:border-yellow-400" onClick={() => equipTestWeapon(type, slots, toPet)}>
              <span className="shrink-0 text-xl"><ItemIcon icon={tpl.icon} big /></span>
              <div>
                <div className="text-xs font-bold text-yellow-200">{tpl.baseName}</div>
                <div className="text-[10px] leading-tight text-gray-400">{tpl.desc}</div>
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
  const sellRows = (
    [
      ['hotbar', hotbar],
      ['bag', bag],
    ] as const
  ).flatMap(([source, list]) => list.flatMap((item, index) => (item ? [{ source: source as SlotSource, index, item }] : [])));
  return (
    <Frame label="工具店" wide>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold tracking-wider text-yellow-400">SHOP // 工具＆缶詰</h3>
        <span className="text-xs font-bold text-amber-300">{gold} SC</span>
      </div>
      <p className="text-[11px] text-gray-400 short:hidden">買った品は工具箱へ入ります。空きがなければ足元に出ます。不要な品は売れます。</p>
      <div className="flex min-h-0 flex-1 touch-pan-y flex-col gap-2 overflow-y-auto pr-1">
        {items.map(({ item, price, sold }, i) => (
          <div key={i} className="retro-panel flex items-center justify-between gap-2 rounded px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-xl"><ItemIcon icon={item.icon} big /></span>
              <div>
                <div className={`text-xs font-bold rarity-${item.rarity}`}>{item.name}</div>
                <div className="text-[10px] text-gray-400">{item.affixes.length ? <AffixList item={item} /> : item.desc}</div>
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
              <div className={`truncate text-xs font-bold rarity-${item.rarity}`}><ItemIcon icon={item.icon} /> {item.name}</div>
              <div className="text-[10px] text-gray-400">{SOURCE_NAME[source]}</div>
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

const SOURCE_NAME = { hotbar: '装備中', bag: '工具箱', storage: 'ロッカー', petSlot: 'ペット' } as const;

/** ペットが持っても効かない特性 */
const idleMods = (item: Item) => item.category !== 'weapon' ? '' : (Object.keys(item.mods ?? {}) as AffixId[])
  .filter(id => id !== 'buddy' && (AFFIXES[id]?.passive || id === 'haste' || id === 'thrift' || id === 'drain'))
  .map(id => AFFIXES[id].name).join('・');

/** ペットに渡す工具を選ぶ */
function PetWeaponPicker({ onDone }: { onDone: () => void }) {
  const hotbar = useGameStore(s => s.hotbar);
  const bag = useGameStore(s => s.bag);
  const rows = ([['bag', bag], ['hotbar', hotbar]] as const)
    .flatMap(([source, list]) => list.flatMap((item, index) => (item?.category === 'weapon' ? [{ source, index, item }] : [])));
  return (
    <div className="flex max-h-[320px] min-h-0 touch-pan-y flex-col gap-1.5 overflow-y-auto pr-1">
      {rows.length === 0 && <p className="py-4 text-center text-xs text-gray-400">渡せる工具がありません</p>}
      {rows.map(({ source, index, item }) => (
        <button key={`${source}:${index}`} className="retro-panel flex items-center gap-2 rounded px-3 py-1.5 text-left hover:border-fuchsia-400" onClick={() => { givePetWeapon(source, index); onDone(); }}>
          <span className="shrink-0 text-xl leading-none"><ItemIcon icon={item.icon} big /></span>
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-xs font-bold rarity-${item.rarity}`}>{item.name}</span>
            <span className="block text-[10px] text-gray-400">{item.affixes.length ? <AffixList item={item} /> : item.desc}</span>
          </span>
          <span className="shrink-0 text-[10px] text-gray-400">{SOURCE_NAME[source]}</span>
        </button>
      ))}
    </div>
  );
}

function PetModal() {
  const gold = useGameStore(s => s.gold);
  const owned = useGameStore(s => s.ownedPets);
  const current = useGameStore(s => s.equippedPetId);
  const held = useGameStore(s => s.petSlot[0]);
  const atHub = useGameStore(s => s.floor === 0);
  const [picking, setPicking] = useState(false);
  const def = current ? getPetDef(current) : null;
  const complete = PET_CATALOG.every(p => owned.includes(p.id));
  const list = [...PET_CATALOG].sort((a, b) => Number(owned.includes(b.id)) - Number(owned.includes(a.id)));
  const showPicker = picking || !atHub;

  return (
    <Frame label="ペット編成" wide roomy>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold tracking-wider text-fuchsia-300">PET CAPSULE // ペット編成</h3>
        <span className="text-xs font-bold text-amber-300">{gold} SC</span>
      </div>

      <div className="retro-panel flex shrink-0 items-center gap-3 rounded-md border-fuchsia-500/60! p-2.5 short:p-2">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center text-3xl leading-none short:h-10 short:w-10 short:text-2xl">{def ? <ItemIcon icon={def.icon} big /> : '—'}</span>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-xs font-bold ${def ? `rarity-${def.rarity}` : 'text-gray-400'}`}>{def?.name ?? 'ペットなし'}</div>
          {def && (held ? (
            <>
              <div className={`truncate text-xs font-bold rarity-${held.rarity}`}><ItemIcon icon={held.icon} /> {held.name}</div>
              {held.affixes.length > 0 && <div className="text-[10px]"><AffixList item={held} /></div>}
              {idleMods(held) && <div className="text-[10px] text-gray-500">ペットでは無効: {idleMods(held)}</div>}
            </>
          ) : <div className="text-[11px] text-gray-400">工具を持っていません</div>)}
        </div>
        {def && (
          <div className="flex shrink-0 flex-col gap-1">
            {atHub && !picking && <button className="retro-btn rounded border-fuchsia-400! px-2.5 py-1 text-xs text-fuchsia-200" onClick={() => setPicking(true)}>{held ? '持ち替え' : '工具を渡す'}</button>}
            {held && <button className="retro-btn rounded px-2.5 py-1 text-xs text-gray-300" onClick={takePetWeapon}>外す</button>}
          </div>
        )}
      </div>
      <p className="shrink-0 text-[11px] leading-snug text-gray-400 short:text-[10px]">工具を1つ持たせると、自動で攻撃します。威力は半分で、攻撃の間隔はどの工具でも同じです。</p>

      {showPicker ? <PetWeaponPicker onDone={() => setPicking(false)} /> : (
        <>
          <div className="flex shrink-0 items-center justify-between text-[11px] text-gray-400">
            <span>見た目 {owned.length}/{PET_CATALOG.length}<span className="ml-2 text-gray-500">強さはどれも同じ</span></span>
            <button className="retro-btn rounded px-2 py-0.5 text-[11px] text-gray-300 disabled:opacity-40" disabled={!def} onClick={() => equipPet('')}>連れていかない</button>
          </div>
          <div className="grid max-h-[260px] min-h-0 touch-pan-y grid-cols-2 gap-1.5 overflow-y-auto pr-1 short:grid-cols-3">
            {list.map(p => {
              const has = owned.includes(p.id);
              const active = current === p.id;
              return (
                <button
                  key={p.id}
                  className={`retro-panel flex items-center gap-2 rounded px-2 py-1.5 text-left ${active ? 'border-yellow-400!' : has ? 'hover:border-yellow-400' : 'cursor-not-allowed'}`}
                  disabled={!has || active}
                  aria-pressed={active}
                  onClick={() => equipPet(p.id)}
                >
                  <span className={`shrink-0 text-xl leading-none ${has ? '' : 'opacity-30 brightness-0 invert'}`}><ItemIcon icon={p.icon} big /></span>
                  <span className="min-w-0">
                    <span className={`block text-[11px] leading-tight font-bold ${has ? `rarity-${p.rarity}` : 'text-gray-500'}`}>{has ? p.name : '？？？'}</span>
                    <span className={`block text-[10px] leading-tight ${active ? 'text-yellow-300' : 'text-gray-400'}`}>{active ? '同行中' : has ? p.desc : 'カプセルから出ます'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-zinc-700 pt-2">
        {!atHub ? <span className="text-[11px] text-gray-400">ペットの変更は0Fでできます</span>
          : picking ? <button className={`${BTN} text-gray-300`} onClick={() => setPicking(false)}>戻る</button>
          : (
            <button className={`${BTN} border-yellow-400! font-bold text-yellow-300 disabled:opacity-40`} disabled={complete} onClick={rollPetGacha}>
              {complete ? 'コンプリート' : <>🎰 カプセルを回す <span className="text-amber-300">({PET_GACHA_COST} SC)</span></>}
            </button>
          )}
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
        <span className="text-4xl"><ItemIcon icon={chest.icon} /></span>
        <span className={`mt-1 text-[10px] font-bold ${rarity ? `rarity-${rarity}` : 'text-gray-400'}`}>{chest.badge}</span>
      </div>
      <div className={`min-h-6 text-base font-bold ${reward ? `rarity-${reward.rarity}` : 'text-gray-300'}`}>
        {reward ? `${reward.rarity === 'legend' ? '👑 ' : ''}${reward.name}` : '抽選中'}
      </div>
      <div className="min-h-8 text-xs text-gray-300">
        {reward && reward.affixes.length > 0 && <div className="mb-1 flex justify-center"><AffixList item={reward} /></div>}
        {reward?.desc}
      </div>
      <button className={`${BTN} mx-auto border-yellow-400! font-bold text-yellow-300 ${chest.spinning ? 'invisible' : ''}`} onClick={claimChestReward}>
        受け取る
      </button>
    </Frame>
  );
}

const VOLUME_ROWS: [VolumeKind, string][] = [['bgm', 'BGM'], ['se', 'SE']];

function VolumeSliders() {
  const volume = useGameStore(s => s.volume);
  return (
    <div className="flex flex-col gap-1 rounded border border-zinc-700 bg-black/40 px-3 py-2 short:gap-0 short:py-1">
      {VOLUME_ROWS.map(([kind, label]) => (
        <label key={kind} className="flex items-center gap-3 text-sm">
          <span className="w-9 shrink-0 text-left font-bold text-gray-200">{label}</span>
          <input
            type="range" min={0} max={100} step={1} value={volume[kind]} aria-label={`${label}の音量`}
            className="volume-slider min-w-0 flex-1"
            style={{ '--fill': `${volume[kind]}%` } as CSSProperties}
            onChange={e => setVolume(kind, Number(e.target.value))}
          />
          <span className="w-8 shrink-0 text-right text-yellow-300">{volume[kind]}</span>
        </label>
      ))}
    </div>
  );
}

function SoundModal() {
  return (
    <Frame label="音量">
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">SOUND // 音量</h3>
      <VolumeSliders />
      <button className={`${BTN} mx-auto text-gray-300`} onClick={close}>閉じる</button>
    </Frame>
  );
}

function HelpModal({ onBack }: { onBack: () => void }) {
  const touch = useGameStore(s => s.touch);
  return (
    <Frame label="ヘルプ" wide roomy>
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">HELP // 操作方法</h3>
      <dl className="grid min-h-0 touch-pan-y grid-cols-1 gap-1.5 overflow-y-auto text-xs short:grid-cols-2 short:gap-1">
        {(touch ? TOUCH_HELP : PC_HELP).map(([key, desc]) => (
          <div key={key} className="retro-panel flex items-center gap-3 rounded px-3 py-2 short:gap-2 short:px-2 short:py-1.5">
            <dt className="w-40 shrink-0 font-bold text-yellow-300 short:w-32 short:text-[11px]">{key}</dt>
            <dd className="text-gray-300 short:text-[11px]">{desc}</dd>
          </div>
        ))}
      </dl>
      <button className={`${BTN} self-end text-gray-300`} onClick={onBack}>戻る</button>
    </Frame>
  );
}

function MenuModal() {
  const [confirm, setConfirm] = useState(false);
  const [help, setHelp] = useState(false);
  if (help) return <HelpModal onBack={() => setHelp(false)} />;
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
          <VolumeSliders />
          <div className="grid grid-cols-2 gap-2">
            <button className={`${BTN} text-gray-200`} onClick={() => UISystem.openModal('codex')}>図鑑</button>
            <button className={`${BTN} text-gray-200`} onClick={() => setHelp(true)}>ヘルプ</button>
          </div>
          <button className={`${BTN} text-gray-200`} onClick={() => setConfirm(true)}>タイトルに戻る</button>
          <button className={`${BTN} text-gray-300`} onClick={close}>閉じる</button>
        </div>
      )}
    </Frame>
  );
}

const CODEX_TABS = [
  ['enemy', '敵', 'text-rose-300'],
  ['weapon', '工具', 'text-lime-300'],
  ['affix', '特性', 'text-amber-300'],
  ['can', '缶詰', 'text-cyan-300'],
  ['pet', 'ペット', 'text-fuchsia-300'],
] as const;
type CodexTab = (typeof CODEX_TABS)[number][0];

function CodexModal() {
  const seenEnemies = useGameStore(s => s.seenEnemies);
  const seenWeapons = useGameStore(s => s.seenWeapons);
  const seenCans = useGameStore(s => s.seenCans);
  const ownedPets = useGameStore(s => s.ownedPets);
  const [tab, setTab] = useState<CodexTab>('enemy');
  const enemies = [...Object.entries(ENEMIES), ...Object.entries(BOSSES)].map(([id, e]) => {
    const k = id as EnemyKind | BossKind;
    return { id, name: e.name, desc: e.desc, family: FAMILY_NAMES[FAMILIES[k]], drops: DROPS[k].map(([t]) => WEAPON_TEMPLATES[t].baseName).join('・') };
  });
  const weapons = [
    ...Object.entries(WEAPON_TEMPLATES).map(([id, w]) => ({ id, icon: w.icon, name: w.baseName, desc: w.desc, from: dropSources(id as WeaponType).map(k => ENEMIES[k].name).join('・') })),
    ...LEGENDARY_WEAPONS.map(w => ({ id: `legend:${w.name}`, icon: w.icon, name: w.name, desc: w.desc, from: '' })),
  ];
  return (
    <Frame label="図鑑" wide>
      <h3 className="text-lg font-bold tracking-wider text-yellow-400">CODEX // 図鑑</h3>
      <p className="text-[11px] text-gray-400 short:hidden">倒した敵と、手にした工具・缶詰が記録されます。開いている間は時間が止まります。</p>
      <div className="flex shrink-0 gap-1" role="tablist">
        {CODEX_TABS.map(([id, label, color]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`retro-btn flex-1 rounded py-1 text-xs font-bold ${tab === id ? `border-yellow-400! ${color}` : 'text-gray-400'}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      <div key={tab} className="flex h-[320px] min-h-0 touch-pan-y flex-col gap-3 overflow-y-auto pr-1 text-left short:h-[220px]">
        {tab === 'enemy' && <section>
          <div className="flex flex-col gap-1.5">
            {enemies.map(e => {
              const known = seenEnemies.includes(e.id);
              return (
                <div key={e.id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? e.name : '？？？'}{known && <span className="ml-2 text-[10px] font-normal text-gray-400">{e.family}</span>}</div>
                  <div className="text-[10px] text-gray-400">{known ? e.desc : 'まだ倒していない'}</div>
                  {known && <div className="text-[10px] text-lime-300/80">ドロップ: {e.drops}</div>}
                </div>
              );
            })}
          </div>
        </section>}
        {tab === 'weapon' && <section>
          <div className="flex flex-col gap-1.5">
            {weapons.map(w => {
              const known = seenWeapons.includes(w.id);
              return (
                <div key={w.id} className="retro-panel rounded px-3 py-1.5">
                  <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? <><ItemIcon icon={w.icon} /> {w.name}</> : '？？？'}</div>
                  <div className="text-[10px] text-gray-400">{known ? w.desc : 'まだ手にしていない'}</div>
                  {known && w.from && <div className="text-[10px] text-rose-300/80">入手先: {w.from}</div>}
                </div>
              );
            })}
          </div>
        </section>}
        {tab === 'affix' && (
          <section className="grid grid-cols-2 gap-1.5">
            {AFFIX_POOL.map(a => (
              <div key={a.id} className="retro-panel rounded px-2 py-1">
                <div className="text-xs font-bold" style={{ color: affixColor(a) }}>{a.name}</div>
                <div className="text-[10px] leading-tight text-gray-400">{a.desc}</div>
              </div>
            ))}
          </section>
        )}
        {tab === 'can' && <section>
          <div className="flex flex-col gap-1.5">
            {Object.entries(CANS).map(([id, c]) => {
              const known = seenCans.includes(id);
              return (
                <div key={id} className="retro-panel flex items-center gap-2 rounded px-3 py-1.5">
                  {known && <span className="shrink-0 text-xl leading-none"><ItemIcon icon={canIcon(id as CanType)} big /></span>}
                  <div>
                    <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? c.name : '？？？'}</div>
                    <div className="text-[10px] text-gray-400">{known ? c.desc : 'まだ手にしていない'}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>}
        {tab === 'pet' && <section>
          <div className="flex flex-col gap-1.5">
            {PET_CATALOG.map(p => {
              const known = ownedPets.includes(p.id);
              return (
                <div key={p.id} className="retro-panel flex items-center gap-2 rounded px-3 py-1.5">
                  {known && <span className="shrink-0 text-xl leading-none"><ItemIcon icon={p.icon} big /></span>}
                  <div>
                    <div className={`text-xs font-bold ${known ? 'text-yellow-200' : 'text-gray-500'}`}>{known ? p.name : '？？？'}</div>
                    <div className="text-[10px] text-gray-400">{known ? p.desc : 'カプセルから出ます'}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>}
      </div>
      <button className={`${BTN} self-end text-gray-300`} onClick={close}>閉じる</button>
    </Frame>
  );
}

function ResetModal() {
  return (
    <Frame label="データの初期化">
      <h3 className="text-xl font-bold tracking-wider text-rose-400">DATA RESET</h3>
      <p className="text-xs leading-relaxed text-gray-200 sm:text-sm">
        セーブデータを初期化しますか？<br />
        到達記録・ロッカー・ペット・図鑑など、<br />すべての進行状況が消えます。
      </p>
      <p className="text-xs font-bold text-rose-400 sm:text-sm">⚠ 消したデータは元に戻せません</p>
      <p className="text-[11px] text-gray-400">音量の設定は残ります</p>
      <div className="mt-1 flex items-center justify-center gap-3">
        <button autoFocus className={`${BTN} text-gray-300`} onClick={close}>やめる</button>
        <button className={`${BTN} border-rose-500! font-bold text-rose-400`} onClick={resetSaveData}>初期化する</button>
      </div>
    </Frame>
  );
}

export function Modals() {
  const modal = useGameStore(s => s.modal);
  if (modal === 'reset') return <ResetModal />;
  if (modal === 'floor') return <FloorModal />;
  if (modal === 'shop') return <ShopModal />;
  if (modal === 'pet') return <PetModal />;
  if (modal === 'chest') return <ChestModal />;
  if (modal === 'menu') return <MenuModal />;
  if (modal === 'sound') return <SoundModal />;
  if (modal === 'rack') return <RackModal />;
  if (modal === 'codex') return <CodexModal />;
  if (modal === 'storage') return <StorageModal />;
  return null;
}
