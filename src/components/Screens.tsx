import { applyUpdate } from '../game/AppUpdate.ts';
import { startGame } from '../game/Engine.ts';
import { UISystem } from '../game/UISystem.ts';
import { useGameStore } from '../store/useGameStore.ts';
import type { UpdateStatus } from '../types/index.ts';

const UPDATE_TEXT: Record<UpdateStatus, string> = {
  idle: 'セーブデータは残ります',
  available: '新しいバージョンがあります',
  checking: '確認中',
  loading: '読み込み中',
  latest: '最新バージョンです',
  done: 'アップデートしました',
  failed: '確認できませんでした。通信環境を確かめてください',
};

function UpdateButton() {
  const status = useGameStore(s => s.update);
  const available = status === 'available';
  const busy = status === 'checking' || status === 'loading';
  const tone = available ? 'text-cyan-300' : status === 'failed' ? 'text-rose-400' : status === 'done' || status === 'latest' ? 'text-lime-300' : 'text-gray-400';
  return (
    <div className="absolute bottom-4 left-4 flex max-w-[60%] flex-col items-start gap-1.5 text-left">
      <p role="status" className={`text-[11px] ${tone}`}>{UPDATE_TEXT[status]}</p>
      <button
        className={`retro-btn rounded px-3 py-1.5 text-xs disabled:opacity-60 ${available ? 'border-cyan-400! font-bold text-cyan-300' : 'text-gray-300 hover:text-cyan-300'}`}
        disabled={busy}
        onClick={() => void applyUpdate()}
      >
        {available ? 'アップデートする' : 'アップデート'}
      </button>
    </div>
  );
}

export function TitleScreen() {
  const best = useGameStore(s => s.bestFloor);
  const covered = useGameStore(s => s.modal !== null);
  return (
    <div inert={covered} className="absolute inset-0 z-40 flex touch-pan-y overflow-y-auto bg-[#0b0b0d]/95 p-4 text-center">
      <div className="m-auto flex flex-col items-center">
        <div className="hazard-bar mb-4 h-3 w-64 rounded-sm sm:w-96 short:mb-2 short:h-2" />
        <h1 className="mb-2 text-4xl font-bold tracking-widest text-yellow-400 drop-shadow-[0_4px_0_#be123c] sm:text-6xl short:mb-1 short:text-4xl">SCRAP &amp; DIE</h1>
        <p className="mb-10 text-xs tracking-[0.25em] text-rose-400 short:mb-6">INDUSTRIAL ROGUE // TOOL SKILL</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button className="retro-btn rounded-lg border-yellow-400! px-10 py-3.5 text-xl tracking-widest text-yellow-300 hover:text-white short:py-2 short:text-lg" onClick={startGame}>
            CLIMB TOWER
          </button>
          <button className="retro-btn rounded-lg px-5 py-3 text-sm text-gray-200 short:py-2" onClick={() => UISystem.openModal('codex')}>
            図鑑
          </button>
        </div>
        {best > 0 && <p className="mt-3 text-xs text-amber-300">最高到達 {best}F</p>}
      </div>
      <UpdateButton />
      {/* 押し間違えないよう、開始ボタンから離して置く */}
      <button className="retro-btn absolute right-4 bottom-4 rounded px-3 py-1.5 text-xs text-gray-400 hover:text-rose-300" onClick={() => UISystem.openModal('reset')}>
        データ初期化
      </button>
    </div>
  );
}

export function GameOverScreen() {
  const r = useGameStore(s => s.result);
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/85 p-4 text-center">
      <h2 className="mb-1 text-4xl font-bold tracking-widest text-rose-500 sm:text-5xl">YOU ARE DEAD</h2>
      <p className="mb-4 text-xs tracking-widest text-yellow-400">スクラップになった</p>
      <div className="retro-panel mb-6 flex min-w-[240px] flex-col gap-1.5 rounded-lg px-6 py-4 text-sm sm:text-base short:mb-3 short:py-2">
        <div>到達フロア: <span className="font-bold text-yellow-300">{r.floor}F</span></div>
        <div>到達ランク: <span className="font-bold text-lime-300">{r.level}</span></div>
        <div>撃破数: <span className="font-bold text-rose-400">{r.kills}</span></div>
        <div>獲得SC: <span className="font-bold text-amber-300">{r.gold} SC</span></div>
      </div>
      <button className="retro-btn rounded-lg border-yellow-400! px-8 py-3 text-lg text-yellow-300" onClick={startGame}>
        次のファイターで挑む
      </button>
    </div>
  );
}
