import { startGame } from '../game/Engine.ts';
import { UISystem } from '../game/UISystem.ts';
import { useGameStore } from '../store/useGameStore.ts';

const PC_HELP = [
  ['WASD / 矢印', '移動（体当たりで鉄扉を破壊）'],
  ['左クリック', '工具スキル'],
  ['1〜4 / ホイール', '工具の切り替え'],
  ['床→枠へドラッグ', '工具・缶詰を拾う'],
  ['枠→敵へドラッグ', '工具や缶詰を投げる'],
  ['缶詰を右クリック / Q', '食べて回復・強化'],
  ['Esc / Space', 'メニュー、開いている画面を閉じる'],
];
const TOUCH_HELP = [
  ['画面左をスライド', '移動（体当たりで鉄扉を破壊）'],
  ['右のパッドをタップ', '近くの敵へ工具スキル'],
  ['パッドをドラッグ', '狙った方向へ工具スキル'],
  ['拾うボタン', '近くの工具・缶詰を拾う'],
  ['枠→敵へドラッグ', '工具や缶詰を投げる'],
  ['缶詰を2回タップ', '食べて回復・強化'],
];

export function TitleScreen() {
  const touch = useGameStore(s => s.touch);
  const best = useGameStore(s => s.bestFloor);
  return (
    <div className="absolute inset-0 z-40 flex touch-pan-y overflow-y-auto bg-[#0b0b0d]/95 p-4 text-center">
      <div className="m-auto flex flex-col items-center">
        <div className="hazard-bar mb-4 h-3 w-64 rounded-sm sm:w-96 short:mb-2 short:h-2" />
        <h1 className="mb-2 text-4xl font-bold tracking-widest text-yellow-400 drop-shadow-[0_4px_0_#be123c] sm:text-6xl short:mb-1 short:text-4xl">SCRAP &amp; DIE</h1>
        <p className="mb-5 text-xs tracking-[0.25em] text-rose-400 short:mb-2">INDUSTRIAL ROGUE // TOOL SKILL</p>
        <p className="mb-7 max-w-lg text-sm leading-relaxed text-gray-300 sm:text-base short:mb-3 short:text-xs">
          工具スキルで戦え。木箱は近づいて壊せる。
          <br />
          鉄扉は<span className="text-yellow-300">体当たりで破る</span>。投げるのはおまけ。
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button className="retro-btn rounded-lg border-yellow-400! px-10 py-3.5 text-xl tracking-widest text-yellow-300 hover:text-white short:py-2 short:text-lg" onClick={startGame}>
            CLIMB TOWER
          </button>
          <button className="retro-btn rounded-lg px-5 py-3 text-sm text-gray-200 short:py-2" onClick={() => UISystem.openModal('codex')}>
            図鑑
          </button>
        </div>
        {best > 0 && <p className="mt-3 text-xs text-amber-300">最高到達 {best}F</p>}
        <dl className="retro-panel mt-7 grid max-w-xl grid-cols-1 gap-x-6 gap-y-2 rounded-lg p-4 text-left text-xs text-gray-300 sm:grid-cols-2 short:mt-3 short:gap-y-1 short:p-2.5">
          {(touch ? TOUCH_HELP : PC_HELP).map(([key, desc]) => (
            <div key={key}>
              <dt className="inline font-bold text-yellow-300">{key}</dt> : <dd className="inline">{desc}</dd>
            </div>
          ))}
        </dl>
      </div>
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
