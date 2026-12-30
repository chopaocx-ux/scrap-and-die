import { affixRows } from '../data/affixes.ts';
import { resetPageZoom } from '../game/InputManager.ts';
import { ItemIcon } from './ItemIcon.tsx';
import { useGameStore } from '../store/useGameStore.ts';

export function Toasts() {
  const toasts = useGameStore(s => s.toasts);
  return (
    <div className="pointer-events-none absolute bottom-32 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1 short:bottom-24" role="status">
      {toasts.map(t => (
        <div key={t.id} className={`retro-panel rounded px-3 py-1 text-xs whitespace-nowrap sm:text-sm ${t.cls}`}>{t.msg}</div>
      ))}
    </div>
  );
}

/** ブラウザにページを拡大されたまま戻らないときの案内。見えている範囲の真ん中に出す */
export function ZoomGuard() {
  const z = useGameStore(s => s.pageZoom);
  if (!z) return null;
  return (
    <div
      role="alert"
      className="retro-panel fixed z-[70] flex flex-col items-center gap-2 rounded-lg px-5 py-3 text-center whitespace-nowrap"
      style={{ left: z.x, top: z.y, transform: `translate(-50%, -50%) scale(${1 / z.scale})` }}
    >
      <p className="text-sm text-yellow-300">画面が拡大されています</p>
      <button className="retro-btn rounded px-5 py-2 text-sm text-gray-100" onClick={resetPageZoom}>元に戻す</button>
      <p className="text-[11px] text-gray-300">戻らないときは2本指でつまんでください</p>
    </div>
  );
}

/** 攻撃力・消費ST・CDはここに出さない */
export function Tooltip() {
  const tip = useGameStore(s => s.tooltip);
  if (!tip) return null;
  const { item, x, y, hint } = tip;
  const rows = affixRows(item);
  // 固定枠の外にはみ出さないようにする
  const box = document.querySelector('[data-framed]')?.getBoundingClientRect()
    ?? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  return (
    <div
      className="retro-panel pointer-events-none fixed z-50 w-[260px] rounded-md px-2.5 py-2 text-xs shadow-xl"
      style={{
        left: Math.max(box.left + 8, Math.min(box.right - 270, x + 14)),
        top: Math.max(box.top + 8, Math.min(box.bottom - 130 - rows.length * 20, y + 14)),
      }}
    >
      <div className={`mb-0.5 font-bold rarity-${item.rarity}`}>{item.rarity === 'legend' && '👑 '}<ItemIcon icon={item.icon} /> {item.name}</div>
      <div className="text-[11px] text-gray-300">{item.desc}</div>
      {rows.length > 0 ? (
        <ul className="mt-1 flex flex-col text-[11px] leading-4">
          {rows.map(r => (
            <li key={r.label}><span className="font-bold" style={{ color: r.color }}>{r.label}</span> <span className="text-gray-400">{r.desc}</span></li>
          ))}
        </ul>
      ) : item.affixes.length > 0 && <div className="mt-0.5 text-[11px] text-emerald-300">特性: {item.affixes.join('・')}</div>}
      <div className="mt-1 border-t border-gray-700 pt-0.5 text-[10px] text-gray-400">{hint}</div>
    </div>
  );
}

export function DragGhost() {
  const drag = useGameStore(s => s.drag);
  if (!drag) return null;
  return (
    <div
      className="pointer-events-none fixed z-50 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-md border-2 border-amber-400 bg-gray-900/90 shadow-2xl"
      style={{ left: drag.x, top: drag.y }}
    >
      <span className="text-xl leading-none"><ItemIcon icon={drag.item.icon} big /></span>
    </div>
  );
}
