import type { ReactNode } from 'react';
import { InventoryDnD, itemHint } from '../game/InventoryDnD.ts';
import { dragState } from '../game/state.ts';
import { UISystem } from '../game/UISystem.ts';
import { useGameStore } from '../store/useGameStore.ts';
import type { SlotSource } from '../types/index.ts';

const GLOW = { legend: 'legend-glow', unique: 'unique-glow', rare: '', common: '' };

export function Slot({ source, index, className = '', children }: { source: SlotSource; index: number; className?: string; children?: ReactNode }) {
  const item = useGameStore(s => s[source][index]);
  const isTarget = useGameStore(s => s.drag?.target === `${source}:${index}`);

  const hover = (e: React.PointerEvent) => {
    if (item && e.pointerType !== 'touch' && !dragState.active) UISystem.showTooltip(item, e.clientX, e.clientY, itemHint(item));
  };

  return (
    <div
      data-slot-source={source}
      data-slot-index={index}
      className={`inv-slot relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md ${item ? GLOW[item.rarity] : ''} ${isTarget ? 'slot-drop-target' : ''} ${className}`}
      onPointerDown={e => e.button === 0 && InventoryDnD.slotDown(source, index, e.nativeEvent)}
      // タッチの長押しでも発火するので、ドラッグ中は無視する
      onContextMenu={() => !dragState.active && InventoryDnD.tryUseItem(source, index)}
      onPointerEnter={hover}
      onPointerMove={hover}
      onPointerLeave={e => e.pointerType !== 'touch' && UISystem.hideTooltip()}
    >
      {item && (
        <>
          <span className="text-xl leading-none">{item.icon}</span>
          {item.shortTag && (
            <span className="mt-0.5 text-[9px] leading-none font-bold" style={{ color: item.tagColor }}>
              {item.shortTag}
            </span>
          )}
        </>
      )}
      {children}
    </div>
  );
}
