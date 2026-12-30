import { useShallow } from 'zustand/react/shallow';
import { getPetDef } from '../data/pets.ts';
import { openPetFromHud, toggleSound } from '../game/Engine.ts';
import { setMinimap } from '../game/view.ts';
import { useGameStore } from '../store/useGameStore.ts';

function Bar({ label, labelCls, barCls, value, max }: { label: string; labelCls: string; barCls: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px]">
      <span className={`w-5 font-bold ${labelCls}`}>{label}</span>
      <div className="bar-bg relative h-3 flex-1 overflow-hidden rounded">
        <div className={`h-full ${barCls}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
        <span className="absolute inset-0 flex items-center justify-center text-[9px] text-white">{value}/{max}</span>
      </div>
    </div>
  );
}

function floorLabel(floor: number) {
  if (floor === 0) return '0F: WAITING ROOM';
  if (floor % 10 === 0) return `${floor}F: BOSS ARENA`;
  if (floor % 5 === 0) return `${floor}F: MID-BOSS`;
  return `${floor}F: TOWER`;
}

function Status() {
  const s = useGameStore(useShallow(s => ({
    floor: s.floor, level: s.level, gold: s.gold, hp: s.hp, maxHp: s.maxHp, mp: s.mp, maxMp: s.maxMp,
    expPct: s.expPct, speedBuff: s.speedBuff, atkBuff: s.atkBuff,
  })));
  return (
    <div className="retro-panel pointer-events-none! absolute top-2 left-2 z-10 flex w-[210px] flex-col gap-1.5 rounded-lg px-3 py-2 sm:top-3 sm:left-3 sm:w-[250px] short:w-[210px] short:gap-1 short:py-1.5">
      <div className="hazard-bar h-1.5 w-full rounded-sm opacity-90" />
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="text-yellow-400">{floorLabel(s.floor)}</span>
        <span className="text-lime-400">RANK.{s.level}</span>
        <span className="text-amber-300">{s.gold} SC</span>
      </div>
      <Bar label="HP" labelCls="text-rose-400" barCls="bg-rose-500" value={s.hp} max={s.maxHp} />
      <Bar label="ST" labelCls="text-cyan-400" barCls="bg-cyan-500" value={s.mp} max={s.maxMp} />
      <div className="bar-bg h-1.5 w-full overflow-hidden rounded">
        <div className="h-full bg-emerald-400" style={{ width: `${s.expPct}%` }} />
      </div>
      <div className="flex min-h-[14px] items-center gap-1.5 text-[10px]">
        {s.speedBuff > 0 && <span className="rounded border border-cyan-500 bg-cyan-900/80 px-1.5 text-cyan-300">⚡速度UP {s.speedBuff}秒</span>}
        {s.atkBuff > 0 && <span className="rounded border border-orange-500 bg-orange-900/80 px-1.5 text-orange-300">🔥攻撃力UP {s.atkBuff}秒</span>}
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
  const status = useGameStore(s => (s.floor === 0 ? 'SAFE ZONE' : s.bossAlive ? 'BOSS ARENA' : `${s.floor}F 探索中`));
  const def = getPetDef(pet);
  return (
    <div className="pointer-events-none! absolute top-2 right-2 z-10 flex flex-col items-end gap-2 sm:top-3 sm:right-3 short:gap-1">
      <div className="pointer-events-auto flex items-center gap-2">
        <button className="retro-panel flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs hover:border-yellow-400" onClick={openPetFromHud}>
          <span className="text-base leading-none">{def.icon}</span>
          <span className="font-bold text-fuchsia-300 short:hidden">{def.name}</span>
          <span className="text-[10px] text-yellow-300">Lv.{petLv}</span>
        </button>
        <button className="retro-btn rounded-md px-2.5 py-1.5 text-xs" onClick={toggleSound} aria-label="サウンド" aria-pressed={soundOn}>
          {soundOn ? '🔊 ON' : '🔇 OFF'}
        </button>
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

export function HudTop() {
  return (
    <>
      <Status />
      <BossBar />
      <PetAndMap />
    </>
  );
}
