import type { CanType } from '../types/index.ts';
import type { ArtPart } from './toolArt.ts';

const n = (v: number) => +v.toFixed(2);
const R = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
const C = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${n(r * 2)} 0a${r} ${r} 0 1 0 ${n(-r * 2)} 0Z`;
const E = (x: number, y: number, rx: number, ry: number) => `M${n(x - rx)} ${n(y)}a${rx} ${ry} 0 1 0 ${n(rx * 2)} 0a${rx} ${ry} 0 1 0 ${n(-rx * 2)} 0Z`;
const P = (...pts: number[]) => 'M' + pts.reduce((s, v, i) => s + (i === 0 ? '' : i % 2 ? ' ' : 'L') + n(v), '') + 'Z';
/** 上端 top・下端 bottom の円筒の側面 */
const side = (x: number, top: number, w: number, bottom: number, ry: number) =>
  `M${n(x)} ${n(top)}V${n(bottom)}A${n(w / 2)} ${ry} 0 0 0 ${n(x + w)} ${n(bottom)}V${n(top)}A${n(w / 2)} ${ry} 0 0 1 ${n(x)} ${n(top)}Z`;
const heart = (x: number, y: number, s: number) => {
  const q = (dx: number, dy: number) => `${n(x + dx * s)} ${n(y + dy * s)}`;
  return `M${q(0, 1)}C${q(-0.5, 0.6)} ${q(-1.1, 0.2)} ${q(-1.1, -0.35)}C${q(-1.1, -1.05)} ${q(-0.2, -1.15)} ${q(0, -0.5)}C${q(0.2, -1.15)} ${q(1.1, -1.05)} ${q(1.1, -0.35)}C${q(1.1, 0.2)} ${q(0.5, 0.6)} ${q(0, 1)}Z`;
};
const bar = (x: number, y: number, len: number, w: number, a: number) => {
  const c = Math.cos(a) * len, s = Math.sin(a) * len, u = -Math.sin(a) * w, v = Math.cos(a) * w;
  return P(x - c + u, y - s + v, x + c + u, y + s + v, x + c - u, y + s - v, x - c - u, y - s - v);
};

const TIN = '#cbd5e1';
const TIN_TOP = '#e2e8f0';
const TIN_IN = '#94a3b8';
const WHITE = '#ffffff';

/** ふつうの缶詰。ラベルの色と縁の色を選べる */
function tin(w: number, top: number, bottom: number, label: string, shade: string, rim = TIN, lid = TIN_TOP, inner = TIN_IN): ArtPart[] {
  const x = 16 - w / 2;
  const ry = w * 0.16;
  return [
    [side(x, top, w, bottom, ry), rim],
    [side(x, top + 2, w, bottom - 2, ry), label],
    [`M${n(x + w - 3.5)} ${n(top + 2 + ry * 0.6)}V${n(bottom - 2 + ry * 0.6)}Q${n(x + w - 1.5)} ${n(bottom - 2 + ry * 0.4)} ${n(x + w)} ${n(bottom - 2)}V${n(top + 2)}Q${n(x + w - 1.5)} ${n(top + 2 + ry * 0.4)} ${n(x + w - 3.5)} ${n(top + 2 + ry * 0.6)}Z`, shade],
    [E(16, top, w / 2, ry), lid],
    [E(16, top, w / 2 - 2, ry * 0.6), inner],
  ];
}

/** 回復缶に共通のハート。大きさ・缶の寸法・星の数で段階を見分ける */
const pips = (count: number, y: number, color: string): ArtPart[] =>
  Array.from({ length: count }, (_, i): ArtPart => [C(16 + (i - (count - 1) / 2) * 4.2, y, 1.4), color]);

const ART: Record<CanType, ArtPart[]> = {
  soup: [
    ...tin(16, 12, 26, '#86efac', '#4ade80'),
    [heart(15.5, 19.6, 3.3), '#e11d48'],
    ...pips(1, 25.4, '#14532d'),
  ],
  canned: [
    ...tin(21, 7, 27, '#22c55e', '#16a34a'),
    [heart(15.5, 17, 5), WHITE],
    [heart(15.5, 17.1, 3.7), '#e11d48'],
    ...pips(2, 25.6, WHITE),
  ],
  yakiniku: [
    ...tin(27, 5, 27, '#15803d', '#14532d', '#eab308', '#fde047', '#ca8a04'),
    [heart(15.5, 16.8, 6.2), '#fde047'],
    [heart(15.5, 17, 4.7), '#f43f5e'],
    [C(13.5, 15.2, 1.1), '#fecdd3'],
    ...pips(3, 26.4, '#fde047'),
  ],
  // 細長いドリンク缶に稲妻
  energy: [
    [side(9, 4, 14, 28, 2.2), TIN],
    [side(9, 6, 14, 26.5, 2.2), '#1e3a8a'],
    [R(19.8, 7.6, 2.4, 20), '#172554'],
    [E(16, 4, 7, 2.2), TIN_TOP],
    [E(16, 4, 4.8, 1.2), TIN_IN],
    [P(18.5, 8.5, 11, 18.5, 15.3, 18.5, 13.5, 27, 21, 16, 16.6, 16), '#fde047'],
    [P(17.2, 11.5, 13, 17.3, 15, 17.3), '#fef9c3'],
  ],
  // 赤い缶に唐辛子と炎
  ramen: [
    ...tin(21, 7, 27, '#dc2626', '#991b1b'),
    ['M16 11C18 14 22.5 16 22 21.5C21.6 25.5 18.5 27 16 27C13 27 10 25 10 21.5C10 19 11.5 17.5 12.5 16C12.8 17.8 13.5 18.5 14.3 18.8C13.8 15.5 14.8 13 16 11Z', '#fb923c'],
    ['M16 17.5C17.5 20 19.8 21 19.5 23.8C19.2 26 17.6 27 16 27C14.2 27 12.6 25.8 12.6 23.8C12.6 21.5 15 20.5 16 17.5Z', '#fde047'],
  ],
  // 水色の缶にみかんと霜
  freeze: [
    ...tin(22, 9, 27, '#38bdf8', '#0284c7', '#e0f2fe', '#f0f9ff', '#bae6fd'),
    [P(5, 9, 27, 9, 27, 14, 24.5, 12.8, 22.5, 16.5, 20, 13.5, 16, 15, 12, 13.5, 9.5, 16.5, 7.5, 12.8, 5, 14), '#f0f9ff'],
    [E(16, 9, 11, 3.5), '#f0f9ff'],
    [E(16, 9, 8.5, 2), '#bae6fd'],
    [C(15.5, 21.5, 6), '#f97316'],
    [C(15.5, 21.5, 4.7), '#fdba74'],
    ...[0, 1, 2].map((i): ArtPart => [bar(15.5, 21.5, 5, 0.55, (i * Math.PI) / 3), '#fff7ed']),
  ],
  // ノズル付きのスプレー缶に盾
  rust: [
    [R(13.5, 2, 5, 5), '#ef4444'],
    [R(18, 3, 3, 2), '#7f1d1d'],
    ['M9 14V12Q10 6.5 16 6.5Q22 6.5 23 12V14Z', TIN],
    [side(9, 11, 14, 28.5, 2.2), TIN],
    [side(9, 12.5, 14, 27, 2.2), '#a16207'],
    [R(20, 14, 2.3, 14), '#713f12'],
    ['M16 15L21 16.8V21C21 24 18.5 26 16 27.2C13.5 26 11 24 11 21V16.8Z', '#fefce8'],
    ['M16 17.2L19 18.3V21C19 23 17.5 24.3 16 25.1Z', '#ca8a04'],
    [C(25, 3, 1.3), '#d9f99d'],
    [C(28, 5.5, 1.1), '#d9f99d'],
    [C(27.5, 1.2, 0.9), '#d9f99d'],
  ],
};

export const CAN_ART: Record<string, { tilt: number; parts: ArtPart[] }> = Object.fromEntries(
  Object.entries(ART).map(([k, parts]) => [`can:${k}`, { tilt: 0, parts }]),
);
