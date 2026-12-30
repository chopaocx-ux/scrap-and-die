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

/** 攻撃力・消費ST・CDはここに出さない */
export function Tooltip() {
  const tip = useGameStore(s => s.tooltip);
  if (!tip) return null;
  const { item, x, y, hint } = tip;
  return (
    <div
      className="retro-panel pointer-events-none fixed z-50 w-[235px] rounded-md px-2.5 py-2 text-xs shadow-xl"
      style={{
        left: Math.max(8, Math.min(window.innerWidth - 245, x + 14)),
        top: Math.max(8, Math.min(window.innerHeight - 140, y + 14)),
      }}
    >
      <div className={`mb-0.5 font-bold rarity-${item.rarity}`}>{item.rarity === 'legend' && '👑 '}{item.icon} {item.name}</div>
      <div className="text-[11px] text-gray-300">{item.desc}</div>
      {item.affixes.length > 0 && <div className="mt-0.5 text-[11px] text-emerald-300">特性: {item.affixes.join('・')}</div>}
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
      <span className="text-xl leading-none">{drag.item.icon}</span>
      {drag.item.shortTag && <span className="mt-0.5 text-[9px] leading-none text-amber-200">{drag.item.shortTag}</span>}
    </div>
  );
}
