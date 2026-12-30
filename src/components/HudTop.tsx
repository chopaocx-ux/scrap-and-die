import { useShallow } from 'zustand/react/shallow';
import { floorTitle } from '../data/floors.ts';
import { getPetDef } from '../data/pets.ts';
import { openPetFromHud, toggleSound } from '../game/Engine.ts';
import { UISystem } from '../game/UISystem.ts';
import { setMinimap } from '../game/view.ts';
import { useGameStore } from '../store/useGameStore.ts';

function Bar({ label, labelCls, barCls, value, max }: { label: string; labelCls: string; barCls: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] short:gap-1 short:text-[9px]">
      <span className={`w-5 font-bold short:w-4 ${labelCls}`}>{label}</span>
      <div className="bar-bg relative h-3 flex-1 overflow-hidden rounded short:h-2">
        <div className={`h-full ${barCls}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
        <span className="absolute inset-0 flex items-center justify-center text-[9px] text-white short:text-[8px]">{value}/{max}</span>
      </div>
    </div>
  );
}

function Status() {
  const s = useGameStore(useShallow(s => ({
    floor: s.floor, level: s.level, gold: s.gold, hp: s.hp, maxHp: s.maxHp, mp: s.mp, maxMp: s.maxMp,
    expPct: s.expPct, speedBuff: s.speedBuff, atkBuff: s.atkBuff, resistBuff: s.resistBuff, slowBuff: s.slowBuff, stunBuff: s.stunBuff, hurtBuff: s.hurtBuff,
  })));
  return (
    <div className="retro-panel pointer-events-none! absolute top-2 left-2 z-10 flex w-[210px] flex-col gap-1.5 rounded-lg px-3 py-2 sm:top-3 sm:left-3 sm:w-[250px] short:w-[156px] short:gap-0.5 short:px-1.5 short:py-1">
      <div className="hazard-bar h-1.5 w-full rounded-sm opacity-90 short:h-1" />
      <div className="flex items-center justify-between text-xs font-bold short:text-[10px]">
        <span className="text-yellow-400 short:hidden">{floorTitle(s.floor)}</span>
        <span className="hidden text-yellow-400 short:inline">{s.floor < 0 ? 'TEST' : `${s.floor}F`}</span>
        <span className="text-lime-400">RANK.{s.level}</span>
        <span className="text-amber-300">{s.gold} SC</span>
      </div>
      <Bar label="HP" labelCls="text-rose-400" barCls="bg-rose-500" value={s.hp} max={s.maxHp} />
      <Bar label="ST" labelCls="text-cyan-400" barCls="bg-cyan-500" value={s.mp} max={s.maxMp} />
      <div className="bar-bg h-1.5 w-full overflow-hidden rounded short:h-1">
        <div className="h-full bg-emerald-400" style={{ width: `${s.expPct}%` }} />
      </div>
      <div className={`flex min-h-[14px] flex-wrap items-center gap-1.5 text-[10px] short:min-h-0 short:text-[9px] ${s.speedBuff > 0 || s.atkBuff > 0 || s.resistBuff > 0 || s.slowBuff > 0 || s.stunBuff > 0 || s.hurtBuff > 0 ? '' : 'short:hidden'}`}>
        {s.speedBuff > 0 && <span className="rounded border border-cyan-500 bg-cyan-900/80 px-1.5 text-cyan-300 short:px-1"><span className="short:hidden">⚡速度UP </span><span className="hidden short:inline">⚡</span>{s.speedBuff}秒</span>}
        {s.atkBuff > 0 && <span className="rounded border border-orange-500 bg-orange-900/80 px-1.5 text-orange-300 short:px-1"><span className="short:hidden">🔥攻撃力UP </span><span className="hidden short:inline">🔥</span>{s.atkBuff}秒</span>}
        {s.resistBuff > 0 && <span className="rounded border border-lime-500 bg-lime-900/80 px-1.5 text-lime-300 short:px-1">防錆 {s.resistBuff}秒</span>}
        {s.slowBuff > 0 && <span className="rounded border border-sky-500 bg-sky-900/80 px-1.5 text-sky-300 short:px-1">鈍足</span>}
        {s.stunBuff > 0 && <span className="rounded border border-yellow-500 bg-yellow-900/80 px-1.5 text-yellow-200 short:px-1">痺れ</span>}
        {s.hurtBuff > 0 && <span className="rounded border border-rose-500 bg-rose-900/80 px-1.5 text-rose-300 short:px-1">異常</span>}
      </div>
    </div>
  );
}

function BossBar() {
  const s = useGameStore(useShallow(s => ({ name: s.bossName, hp: s.bossHp, max: s.bossMaxHp })));
  if (!s.name) return null;
  return (
    <div className="retro-panel pointer-events-none! absolute top-3 left-1/2 z-20 w-[260px] -translate-x-1/2 rounded-lg px-4 py-2 md:w-[360px] short:w-[260px] short:py-1">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-bold tracking-wider text-rose-400">{s.name}</span>
        <span className="text-[10px] text-gray-300">{s.hp}/{s.max}</span>
      </div>
      <div className="bar-bg h-3.5 w-full overflow-hidden rounded short:h-2.5">
        <div className="h-full bg-linear-to-r from-rose-600 to-amber-500" style={{ width: `${(s.hp / s.max) * 100}%` }} />
      </div>
    </div>
  );
}

function PetAndMap() {
  const pet = useGameStore(s => s.equippedPetId);
  const petLv = useGameStore(s => s.petLevels[pet] ?? 1);
  const soundOn = useGameStore(s => s.soundOn);
  const status = useGameStore(s => (s.floor < 0 ? 'TEST ROOM' : s.floor === 0 ? 'SAFE ZONE' : s.bossAlive ? 'BOSS ARENA' : floorTitle(s.floor)));
  const def = pet ? getPetDef(pet) : null;
  return (
    <div className="pointer-events-none! absolute top-2 right-2 z-10 flex flex-col items-end gap-2 sm:top-3 sm:right-3 short:gap-1">
      <div className="pointer-events-auto flex items-center gap-2">
        <button className="retro-panel flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs hover:border-yellow-400" onClick={openPetFromHud}>
          <span className="text-base leading-none">{def?.icon ?? '—'}</span>
          <span className="font-bold text-fuchsia-300 short:hidden">{def?.name ?? 'ペットなし'}</span>
          {def && <span className="text-[10px] text-yellow-300">Lv.{petLv}</span>}
        </button>
        <button className="retro-btn rounded-md px-2.5 py-1.5 text-xs" onClick={toggleSound} aria-label="サウンド" aria-pressed={soundOn}>
          {soundOn ? '🔊 ON' : '🔇 OFF'}
        </button>
        <MenuButton />
      </div>
      <div className="retro-panel flex flex-col gap-1 rounded-md p-1.5">
        <div className="flex items-center justify-between px-0.5 text-[9px] text-gray-400">
          <span>RADAR</span>
          <span className="text-yellow-300">{status}</span>
        </div>
        <canvas ref={setMinimap} width={144} height={108} className="rounded-sm border border-zinc-700 bg-[#070709] short:h-[72px] short:w-24" />
      </div>
    </div>
  );
}

function MenuButton() {
  const playing = useGameStore(s => s.mode === 'play');
  if (!playing) return null;
  return (
    <button className="retro-btn rounded-md px-2.5 py-1.5 text-xs" onClick={() => UISystem.openModal('menu')}>
      メニュー
    </button>
  );
}

export function HudTop() {
  return (
    <>
      <Status />
      <BossBar />
      <PetAndMap />
    </>
  );
}
