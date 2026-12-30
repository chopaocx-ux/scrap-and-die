import { affixRows } from '../data/affixes.ts';
import { itemArt } from '../data/toolArt.ts';
import type { Item } from '../types/index.ts';

/** 工具と缶詰は図形で描き、それ以外は絵文字のまま出す */
export function ItemIcon({ icon, big }: { icon: string; big?: boolean }) {
  const art = itemArt(icon);
  if (!art) return <>{icon}</>;
  const { tilt, parts } = art;
  return (
    <svg viewBox="-2 -2 36 36" width={big ? '1.65em' : '1.3em'} height={big ? '1.65em' : '1.3em'} className="inline-block align-[-0.25em]" aria-hidden="true">
      <g transform={`rotate(${tilt} 16 16)`} strokeLinejoin="round">
        {parts.map(([d], i) => <path key={`o${i}`} d={d} fill="none" stroke="#020617" strokeWidth="2.6" />)}
        {parts.map(([d, c], i) => <path key={i} d={d} fill={c} />)}
      </g>
    </svg>
  );
}

export function AffixList({ item }: { item: Item }) {
  const rows = affixRows(item);
  if (!rows.length) return <>{item.affixes.join(' / ')}</>;
  return (
    <span className="inline-flex flex-wrap gap-x-2">
      {rows.map(r => <span key={r.label} className="whitespace-nowrap" style={{ color: r.color }} title={r.desc}>{r.label}</span>)}
    </span>
  );
}
