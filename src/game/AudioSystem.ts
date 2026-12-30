/** 効果音は Web Audio API で合成する */
export const AudioSystem = {
  enabled: true,
  ctx: null as AudioContext | null,

  init() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  tone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType = 'square', volume = 0.08, delay = 0) {
    if (!this.enabled) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // 音を鳴らせなくてもゲームは続ける
    }
  },

  autoSlash() { this.tone(320, 120, 0.06, 'sawtooth', 0.05); },
  skillCast() { this.tone(520, 220, 0.09, 'square', 0.07); },
  hit() { this.tone(240, 80, 0.06, 'triangle', 0.08); },
  potBreak() { this.tone(190, 65, 0.08, 'sawtooth', 0.07); },
  doorClank() { this.tone(680, 420, 0.05, 'triangle', 0.06); },
  explode() {
    this.tone(130, 32, 0.24, 'sawtooth', 0.13);
    this.tone(90, 28, 0.28, 'square', 0.09, 0.03);
  },
  shock() {
    this.tone(1400, 360, 0.12, 'sawtooth', 0.09);
    this.tone(980, 1800, 0.1, 'square', 0.07, 0.04);
  },
  coin() { this.tone(1180, 1680, 0.06, 'sine', 0.06); },
  pickup() {
    this.tone(660, 980, 0.07, 'square', 0.06);
    this.tone(980, 1320, 0.08, 'square', 0.06, 0.05);
  },
  uniqueDrop() {
    this.tone(880, 880, 0.08, 'square', 0.09, 0);
    this.tone(1174, 1174, 0.08, 'square', 0.09, 0.07);
    this.tone(1760, 2093, 0.18, 'square', 0.1, 0.14);
  },
  legendDrop() {
    [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) =>
      this.tone(f, f * 1.03, 0.14, 'square', 0.09, i * 0.06)
    );
  },
  gachaTick() { this.tone(720, 520, 0.03, 'square', 0.045); },
  doorOpen() {
    this.tone(150, 42, 0.16, 'sawtooth', 0.11);
    this.tone(420, 110, 0.12, 'square', 0.08, 0.02);
    this.tone(860, 260, 0.09, 'triangle', 0.06, 0.05);
  },
  levelUp() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f * 1.02, 0.1, 'square', 0.08, i * 0.07));
  },
  hurt() { this.tone(160, 55, 0.14, 'sawtooth', 0.1); },
  throwWhoosh() { this.tone(420, 180, 0.09, 'triangle', 0.07); },
  throwClang() {
    this.tone(920, 320, 0.12, 'square', 0.1);
    this.tone(1420, 620, 0.09, 'sawtooth', 0.07, 0.02);
  },
};
