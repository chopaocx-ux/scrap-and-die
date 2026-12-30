import { BGM, DEFAULT_VOLUME, SE_MAX_GAIN, type BgmId } from '../data/bgm.ts';
import { SE, SE_IDS, seSrc, type SeId, type SeOpts } from '../data/se.ts';
import type { Volume } from '../types/index.ts';

const FADE_OUT = 0.6;
/** 耳の感じ方に近づけるため、スライダーの値を2乗して使う */
const curve = (v: number) => (v / 100) ** 2;

interface Track { el: HTMLAudioElement; fade: GainNode; timer: ReturnType<typeof setTimeout> | 0 }
const tracks = new Map<BgmId, Track>();
let seBus: GainNode | null = null;
let bgmBus: GainNode | null = null;
let hidden = false;
let lastPreview = 0;

/** 同時に鳴らせる効果音の数 */
const MAX_VOICES = 24;
const buffers = new Map<SeId, AudioBuffer>();
const lastPlayed = new Map<SeId, number>();
let loading: Promise<void> | null = null;
let voices = 0;

async function loadSe(id: SeId, decoder: BaseAudioContext) {
  try {
    const res = await fetch(seSrc(id));
    if (!res.ok) return;
    buffers.set(id, await decoder.decodeAudioData(await res.arrayBuffer()));
  } catch {
    // 読めなかった音は鳴らさずにゲームを続ける
  }
}

function ramp(node: GainNode, to: number, sec: number) {
  const now = node.context.currentTime;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(node.gain.value, now);
  node.gain.linearRampToValueAtTime(to, now + sec);
}

function startTrack(t: Track) {
  if (hidden || !t.el.paused) return;
  // 自動再生を止められたときは、次の操作で init() から鳴らし直す
  t.el.play().catch(() => {});
}

function trackOf(id: BgmId): Track | null {
  const found = tracks.get(id);
  if (found) return found;
  const ctx = AudioSystem.ctx;
  if (!ctx || !bgmBus) return null;
  const el = new Audio(BGM[id].src);
  el.loop = true;
  el.preload = 'auto';
  const fade = ctx.createGain();
  fade.gain.value = 0;
  ctx.createMediaElementSource(el).connect(fade);
  fade.connect(bgmBus);
  const t = { el, fade, timer: 0 as Track['timer'] };
  tracks.set(id, t);
  return t;
}

/** 効果音は読み込んでおいた音声を Web Audio API で鳴らし、BGM は音声ファイルを流す */
export const AudioSystem = {
  enabled: true,
  ctx: null as AudioContext | null,
  /** 一時的な音量の倍率 */
  gain: 1,
  volume: { ...DEFAULT_VOLUME } as Volume,
  bgm: null as BgmId | null,

  init() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      seBus = this.ctx.createGain();
      bgmBus = this.ctx.createGain();
      seBus.gain.value = curve(this.volume.se) * SE_MAX_GAIN;
      bgmBus.gain.value = curve(this.volume.bgm);
      // 効果音が重なっても割れないように抑える
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 0;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.15;
      // コンプレッサーが自動で持ち上げるぶん（約4.3dB）を打ち消す
      const trim = this.ctx.createGain();
      trim.gain.value = 0.61;
      seBus.connect(limiter);
      limiter.connect(trim);
      trim.connect(this.ctx.destination);
      bgmBus.connect(this.ctx.destination);
      this.preloadSe();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const t = this.bgm && tracks.get(this.bgm);
    if (t) startTrack(t);
  },

  setVolume(volume: Volume) {
    this.volume = { ...volume };
    if (!seBus || !bgmBus) return;
    ramp(seBus, curve(volume.se) * SE_MAX_GAIN, 0.03);
    ramp(bgmBus, curve(volume.bgm), 0.03);
  },
  /** スライダーを動かしたときに効果音の大きさを確かめる */
  previewSe() {
    const now = Date.now();
    if (now - lastPreview < 150) return;
    lastPreview = now;
    this.play('pickup');
  },

  /** 曲を切り替える。同じ曲ならそのまま流す */
  playBgm(id: BgmId | null) {
    if (id === this.bgm) return;
    const prev = this.bgm && tracks.get(this.bgm);
    this.bgm = id;
    if (prev) {
      ramp(prev.fade, 0, FADE_OUT);
      prev.timer = setTimeout(() => prev.el.pause(), FADE_OUT * 1000 + 50);
    }
    const t = id && trackOf(id);
    if (!id || !t) return;
    clearTimeout(t.timer);
    if (BGM[id].restart) t.el.currentTime = 0;
    ramp(t.fade, BGM[id].gain, BGM[id].fadeIn);
    startTrack(t);
  },
  /** すぐ流せるように先に読み込んでおく */
  preloadBgm(id: BgmId) {
    trackOf(id);
  },
  /** 別のタブを見ている間は BGM を止める */
  setHidden(value: boolean) {
    hidden = value;
    const t = this.bgm && tracks.get(this.bgm);
    if (!t) return;
    if (value) t.el.pause();
    else startTrack(t);
  },

  /** 効果音をすべて読み込む。操作の前でも準備できるようにしておく */
  preloadSe() {
    if (!loading && this.enabled && typeof OfflineAudioContext !== 'undefined') {
      const decoder = new OfflineAudioContext(1, 1, 48000);
      loading = Promise.all(SE_IDS.map(id => loadSe(id, decoder))).then(() => {});
    }
    return loading ?? Promise.resolve();
  },

  play(id: SeId, { vol = 1, rate = 1, delay = 0, fit }: SeOpts = {}) {
    if (!this.enabled || this.volume.se <= 0) return;
    if (!this.ctx) this.init();
    const buf = buffers.get(id);
    if (!this.ctx || !seBus || !buf || voices >= MAX_VOICES) return;
    const def = SE[id];
    const at = this.ctx.currentTime + delay;
    const prev = lastPlayed.get(id);
    if (prev !== undefined && Math.abs(at - prev) < def.gap) return;
    lastPlayed.set(id, at);
    try {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = fit ? Math.min(1.6, Math.max(0.6, buf.duration / fit)) : rate * (1 + (Math.random() * 2 - 1) * def.vary);
      gain.gain.value = def.gain * vol * this.gain;
      src.connect(gain);
      gain.connect(seBus);
      voices++;
      src.onended = () => {
        voices--;
        gain.disconnect();
      };
      src.start(at);
    } catch {
      // 音を鳴らせなくてもゲームは続ける
    }
  },
};
