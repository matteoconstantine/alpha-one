import { fade, sample, tau, voice } from './audio-synth.js';

// D minor, 4/4. Leave space after the leap and two falling notes; the
// second eight bars answer the same figure over a moving bass pulse.
const harmony = [
  [38, 53, 57, 64],
  [34, 53, 57, 62],
  [41, 53, 57, 60],
  [36, 52, 55, 62],
  [31, 50, 58, 62],
  [34, 53, 57, 65],
  [38, 50, 57, 64],
  [33, 52, 55, 62],
];
// [beat, MIDI pitch]
const melody = [
  [
    [0.5, 62],
    [1.5, 69],
    [2.25, 67],
    [3.5, 64],
  ],
  [
    [0.5, 65],
    [2, 62],
  ],
  [
    [1.5, 60],
    [2.5, 65],
    [3, 69],
  ],
  [[0, 67]],
  [
    [0.5, 62],
    [1.5, 70],
    [2.25, 69],
    [3.5, 65],
  ],
  [
    [0.5, 67],
    [1.5, 65],
    [2, 62],
  ],
  [
    [1, 57],
    [2.5, 64],
  ],
  [
    [0, 62],
    [1.5, 61],
  ],
];

function instruments(ctx) {
  const { exp, sin } = Math;
  const stereo = { rate: 16000, stereo: true };
  // Detuned bowed partials with independent bow pressure at each ear.
  const bow = sample(
    ctx,
    7.6,
    (t, low, n, side) => {
      const p = tau * 220 * t + 0.12 * sin(t * 9 + side);
      const pressure = 0.76 + 0.21 * sin(t * 2.7 + side);
      return (
        0.41 * sin(p) +
        0.24 * sin(p * (side ? 1.003 : 0.997)) +
        pressure * (0.17 * sin(2 * p) + 0.09 * sin(3.004 * p) + 0.07 * low)
      );
    },
    stereo,
  );
  // Felt strike, slightly inharmonic tines and a wide, late answer.
  const key = sample(
    ctx,
    3.4,
    (t, low, n, side) => {
      const p = tau * 293.665 * t;
      const echo = t - (side ? 0.39 : 0.55);
      return (
        (1 - exp(-210 * t)) *
        ((0.52 * sin(p) + 0.2 * sin(p * 1.004)) * exp(-1.6 * t) +
          (0.25 * sin(2.007 * p) + 0.12 * sin(4.12 * p)) * exp(-5 * t) +
          low * exp(-48 * t) +
          (echo > 0 ? 0.14 * sin(tau * 293.3 * echo) * exp(-1.8 * echo) : 0))
      );
    },
    stereo,
  );
  const drum = sample(ctx, 1.6, (t, low, n) =>
    Math.tanh(
      1.2 * sin(310 * t + 7 * Math.log1p(58 * t)) * exp(-4.3 * t) +
        (0.34 * sin(545 * t) + low) * exp(-9 * t) +
        n * 0.24 * exp(-88 * t),
    ),
  );
  return { bow: [57, bow], key: [62, key], drum: [38, drum] };
}

export class Score {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.notes = new Set();
  }

  note(id, pitch, start, level, length, attack) {
    const [root, buffer] = this.bank[id];
    const rate = 2 ** ((pitch - root) / 12);
    const sound = voice(this.ctx, this.output, buffer, length ? 0 : level, { rate, when: start });
    if (length) {
      const end = start + length;
      sound.gain.setValueAtTime(0, start);
      sound.gain.linearRampToValueAtTime(level, start + attack);
      sound.gain.setValueAtTime(level, end - Math.min(1.3, length * 0.6));
      sound.gain.linearRampToValueAtTime(0, end);
      sound.source.stop(end);
    }
    this.notes.add(sound);
    sound.onend = () => this.notes.delete(sound);
    return sound;
  }

  set(scene) {
    const mode = scene === 'loading' ? 'buy' : scene;
    if (mode === this.mode) return;
    // The round event precedes the result transition. Let its cadence ring.
    if (!(this.mode === 'live' && (mode === 'result' || mode === 'over'))) {
      for (const sound of this.notes) fade(this.ctx, sound, mode ? 0.25 : 0.04);
      this.notes.clear();
    }
    this.mode = mode;
    if (mode) this.bank ??= instruments(this.ctx);
    if (mode === 'lobby' || mode === 'buy' || mode === 'over')
      this.bar(0, this.ctx.currentTime + (mode === 'over' ? 3.6 : 0.025));
  }

  bar(index, start) {
    const ready = this.mode === 'buy';
    const beat = ready ? 0.67 : 0.8;
    const level = ready ? 0.53 : this.mode === 'over' ? 0.7 : 1;
    const phrase = index % harmony.length;
    const [root, ...chord] = harmony[phrase];
    const bass = this.note('bow', root, start, 0.19 * level, beat * 3, 0.28);
    // The bass releases a beat early. Use its end to queue one more bar on
    // the audio clock. No interval, backlog on stalls or timer while muted.
    bass.onend = () => {
      this.notes.delete(bass);
      if (this.mode === 'lobby' || this.mode === 'buy' || this.mode === 'over')
        this.bar((index + 1) % 16, Math.max(this.ctx.currentTime + 0.01, start + beat * 4));
    };
    for (const pitch of chord) this.note('bow', pitch, start, 0.074 * level, beat * 5.5, 1.05);
    if (!ready) {
      for (const [offset, pitch] of melody[phrase])
        this.note('key', pitch, start + offset * beat, 0.18 * level);
    }
    if (ready || index >= 8) {
      for (const offset of [0, 1.5, 2.5, 3])
        this.note('key', root + 12, start + offset * beat, 0.11 * level, 0.48, 0.045);
    }
    if (phrase % 2 === 0 || index >= 8) this.note('drum', 38, start, 0.28 * level);
    if (ready || phrase === 3 || index >= 8) this.note('drum', 43, start + 2.75 * beat, 0.14 * level);
  }

  cue(kind) {
    if (!this.mode) return;
    const launch = kind === 'start';
    const win = kind === 'win';
    const t = this.ctx.currentTime + (launch ? 0.01 : 0.19);
    this.note('drum', win ? 40 : 36, t, 0.36);
    const chord = launch ? [38, 57] : win ? [38, 54, 57, 64] : [34, 50, 53, 57];
    for (const pitch of chord) this.note('bow', pitch, t, 0.15, launch ? 1.1 : 3.4, 0.13);
    const line = launch ? [50, 57, 62] : win ? [62, 69, 76, 74] : [57, 53, 52, 50];
    line.forEach((pitch, i) => this.note('key', pitch, t + i * (launch ? 0.105 : 0.26), 0.21));
  }
}
