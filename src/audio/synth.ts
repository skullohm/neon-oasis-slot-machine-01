import { AUDIO } from '../game/config';

/**
 * Every sound in NEON OASIS is synthesised at runtime. No audio files.
 *
 * Two rules govern this module:
 *
 * 1. The rAF scheduler decides WHEN a sound begins. The AudioContext clock
 *    decides everything INSIDE it. Anything rhythmic (the win arpeggio, the
 *    coin-tick run) is scheduled up front against ctx.currentTime so it stays
 *    in time even when frames drop.
 *
 * 2. Nothing is ever hard-stopped. panic() ramps to zero over 20ms, because
 *    an abrupt stop() on a running oscillator produces a click, and the worst
 *    possible moment for that click is the end of an anticipation sweep.
 */

type Ramp = (value: number, at: number) => void;

interface Voice {
  stop(at: number): void;
}

export interface Synth {
  /** Create/resume the context. Safe to call repeatedly; must follow a gesture. */
  unlock(): void;
  readonly ready: boolean;
  readonly muted: boolean;
  setMuted(muted: boolean): void;

  whirStart(durationMs: number): void;
  whirStop(): void;
  click(index: number): void;
  sweep(durationMs: number): void;
  win(payout: number, bet: number, countMs: number): void;
  blip(): void;
  denied(): void;
  panic(): void;
  dispose(): void;
}

const NOW_PAD = AUDIO.lookahead;

export function createSynth(): Synth {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = true;
  let voices = new Set<Voice>();
  let whir: { stop(at: number): void; ramp: Ramp } | null = null;
  let noise: AudioBuffer | null = null;

  function ensure(): AudioContext | null {
    if (ctx) return ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    ctx = new Ctor();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : AUDIO.masterGain;
    master.connect(comp);
    comp.connect(ctx.destination);

    // One second of white noise, reused by every percussive voice.
    const frames = ctx.sampleRate;
    noise = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;

    return ctx;
  }

  function track(node: AudioScheduledSourceNode, stopAt: number) {
    if (voices.size >= AUDIO.voiceCap) return false;
    const voice: Voice = { stop: (at) => { try { node.stop(at); } catch { /* already stopped */ } } };
    voices.add(voice);
    node.onended = () => voices.delete(voice);
    node.stop(stopAt);
    return true;
  }

  /** A single enveloped oscillator. Returns its gain node for further routing. */
  function tone(opts: {
    type: OscillatorType;
    freq: number;
    freqEnd?: number;
    at: number;
    dur: number;
    peak: number;
    attack?: number;
    exponential?: boolean;
    destination?: AudioNode;
  }) {
    const c = ctx!;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const attack = opts.attack ?? 0.004;

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, opts.at);
    if (opts.freqEnd !== undefined) {
      if (opts.exponential) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), opts.at + opts.dur);
      } else {
        osc.frequency.linearRampToValueAtTime(opts.freqEnd, opts.at + opts.dur);
      }
    }

    gain.gain.setValueAtTime(0.0001, opts.at);
    gain.gain.exponentialRampToValueAtTime(opts.peak, opts.at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.at + opts.dur);

    osc.connect(gain);
    gain.connect(opts.destination ?? master!);
    osc.start(opts.at);
    if (!track(osc, opts.at + opts.dur + 0.02)) {
      osc.disconnect();
      gain.disconnect();
    }
    return gain;
  }

  /** A filtered noise burst. The percussive backbone of clicks and coin ticks. */
  function burst(opts: { at: number; dur: number; peak: number; freq: number; q: number }) {
    const c = ctx!;
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();

    src.buffer = noise;
    src.loop = true;
    filter.type = 'bandpass';
    filter.frequency.value = opts.freq;
    filter.Q.value = opts.q;

    gain.gain.setValueAtTime(opts.peak, opts.at);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.at + opts.dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master!);
    src.start(opts.at);
    if (!track(src, opts.at + opts.dur + 0.02)) {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    }
  }

  const now = () => (ctx ? ctx.currentTime + NOW_PAD : 0);

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') void c.resume();
    },
    get ready() {
      return ctx !== null && ctx.state === 'running';
    },
    get muted() {
      return muted;
    },
    setMuted(next: boolean) {
      muted = next;
      if (!ctx) {
        if (!next) this.unlock();
        return;
      }
      const t = ctx.currentTime;
      master!.gain.cancelScheduledValues(t);
      master!.gain.setValueAtTime(master!.gain.value, t);
      master!.gain.linearRampToValueAtTime(next ? 0.0001 : AUDIO.masterGain, t + 0.06);
      if (!next && ctx.state === 'suspended') void ctx.resume();
    },

    /** Low mechanical whir, pitch drifting up across the spin. */
    whirStart(durationMs: number) {
      if (!ensure()) return;
      this.whirStop();
      const c = ctx!;
      const at = now();
      const dur = durationMs / 1000;

      const osc = c.createOscillator();
      const detune = c.createOscillator();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      const wobble = c.createOscillator();
      const wobbleGain = c.createGain();

      osc.type = 'sawtooth';
      detune.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, at);
      osc.frequency.linearRampToValueAtTime(74, at + dur);
      detune.frequency.setValueAtTime(52 * 1.005, at);
      detune.frequency.linearRampToValueAtTime(74 * 1.005, at + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, at);
      filter.frequency.linearRampToValueAtTime(520, at + dur);
      filter.Q.value = 3;

      // A slow amplitude wobble is what makes it read as machinery rather than a drone.
      wobble.type = 'sine';
      wobble.frequency.value = 17;
      wobbleGain.gain.value = 0.035;
      wobble.connect(wobbleGain);

      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.11, at + 0.08);
      wobbleGain.connect(gain.gain);

      osc.connect(filter);
      detune.connect(filter);
      filter.connect(gain);
      gain.connect(master!);

      osc.start(at);
      detune.start(at);
      wobble.start(at);

      const ramp: Ramp = (value, t) => {
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, value), t + 0.09);
      };

      const stop = (t: number) => {
        ramp(0.0001, t);
        [osc, detune, wobble].forEach((n) => {
          try { n.stop(t + 0.14); } catch { /* already stopped */ }
        });
      };

      whir = { stop, ramp };
    },

    whirStop() {
      if (!whir || !ctx) return;
      whir.stop(ctx.currentTime);
      whir = null;
    },

    /** Short percussive click, one per reel, pitched slightly up each time. */
    click(index: number) {
      if (!ensure()) return;
      const at = now();
      burst({ at, dur: 0.055, peak: 0.5, freq: 1500 + index * 260, q: 5 });
      tone({ type: 'triangle', freq: 190 - index * 14, at, dur: 0.07, peak: 0.16 });
    },

    /** Rising sine sweep. The anticipation tell. */
    sweep(durationMs: number) {
      if (!ensure()) return;
      const c = ctx!;
      const at = now();
      const dur = Math.max(0.15, durationMs / 1000);

      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, at);
      osc.frequency.exponentialRampToValueAtTime(900, at + dur);

      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.13, at + dur * 0.75);
      // Ramped out, never stopped cold: a pop here would land on the single
      // most dramatic beat in the game.
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

      osc.connect(gain);
      gain.connect(master!);
      osc.start(at);
      if (!track(osc, at + dur + 0.05)) {
        osc.disconnect();
        gain.disconnect();
      }
    },

    /**
     * Ascending arpeggio plus a coin-drop tick run that spans the credit
     * count-up. A big win layers a longer fanfare on top.
     */
    win(payout: number, bet: number, countMs: number) {
      if (!ensure()) return;
      const at = now();
      const big = payout >= bet * 10;

      const arp = big
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5];

      arp.forEach((freq, i) => {
        const t = at + i * (big ? 0.085 : 0.075);
        tone({ type: 'triangle', freq, at: t, dur: big ? 0.42 : 0.26, peak: 0.2 });
        if (big) tone({ type: 'sine', freq: freq * 2, at: t, dur: 0.3, peak: 0.08 });
      });

      if (big) {
        // Sustained fifth underneath, so the fanfare has a floor to sit on.
        const held = at + arp.length * 0.085;
        tone({ type: 'sawtooth', freq: 130.81, at: held, dur: 1.1, peak: 0.09, attack: 0.05 });
        tone({ type: 'sawtooth', freq: 196.0, at: held, dur: 1.1, peak: 0.07, attack: 0.06 });
      }

      // Coin ticks, scheduled up front on the audio clock so they stay even.
      const countSec = Math.max(0.2, countMs / 1000);
      const ticks = Math.min(24, Math.max(6, Math.floor(countSec / 0.07)));
      for (let i = 0; i < ticks; i++) {
        const t = at + (countSec * i) / ticks;
        burst({ at: t, dur: 0.022, peak: 0.22, freq: 2600 + (i % 3) * 320, q: 9 });
      }
    },

    /** Button press. */
    blip() {
      if (!ensure()) return;
      const at = now();
      tone({ type: 'square', freq: 880, freqEnd: 1180, at, dur: 0.045, peak: 0.11, exponential: true });
    },

    /** Insufficient credits: descending two-tone buzz. */
    denied() {
      if (!ensure()) return;
      const at = now();
      tone({ type: 'square', freq: 320, at, dur: 0.11, peak: 0.13 });
      tone({ type: 'square', freq: 200, at: at + 0.12, dur: 0.16, peak: 0.13 });
    },

    /** Silence everything without clicking. Used by abortRun(). */
    panic() {
      if (!ctx || !master) return;
      const t = ctx.currentTime;
      this.whirStop();

      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
      master.gain.linearRampToValueAtTime(0.0001, t + AUDIO.panicRamp);

      voices.forEach((v) => v.stop(t + AUDIO.panicRamp + 0.01));
      voices = new Set();

      // Restore the bus once the tail has gone, so the next spin is audible.
      master.gain.setValueAtTime(0.0001, t + AUDIO.panicRamp + 0.02);
      master.gain.linearRampToValueAtTime(muted ? 0.0001 : AUDIO.masterGain, t + AUDIO.panicRamp + 0.06);
    },

    dispose() {
      this.panic();
      voices.clear();
      void ctx?.close();
      ctx = null;
      master = null;
    },
  };
}
