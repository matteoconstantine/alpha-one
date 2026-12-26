import { sample, tau } from './audio-synth.js';

const { sin, exp, tanh, log1p } = Math;
const pulse = (t, center, sharpness) => exp(-Math.abs(t - center) * sharpness);

// One reflection send per space, not per shot. An early tiled slap inside;
// a wider, much later return from the buildings around the yard.
export function reflections(ctx, output, inside) {
  if (!ctx.createConvolver) return output;
  const input = ctx.createGain();
  const tail = ctx.createConvolver();
  const rate = ctx.sampleRate;
  const lead = inside ? 0.011 : 0.065;
  const impulse = sample(
    ctx,
    inside ? 0.34 : 0.78,
    (t, low, n) =>
      t < lead
        ? 0
        : (low + 0.12 * n) * 0.016 * Math.sqrt(48000 / rate) * exp(-(t - lead) * (inside ? 17 : 8)),
    { stereo: true, rate },
  );
  for (const side of [0, 1]) {
    const out = impulse.getChannelData(side);
    out[Math.round(rate * lead * (1 + 0.23 * side))] = inside ? 0.2 : 0.12;
    out[Math.round(rate * lead * (2.5 - 0.4 * side))] = -0.08;
  }
  tail.normalize = false;
  tail.buffer = impulse;
  input.connect(output);
  input.connect(tail).connect(output);
  return input;
}

export function effects(ctx) {
  const bank = {};
  const sound = (name, seconds, wave) => (bank[name] = sample(ctx, seconds, wave));
  // Crack, decaying pressure wave, action cycling and a low diffuse report.
  for (const [id, pitch, decay, bolt] of [
    ['pistol', 89, 23, 0.072],
    ['smg', 106, 32, 0.042],
    ['rifle', 61, 17, 0.058],
  ]) {
    sound(id, 0.46, (t, low, n) => {
      const snap = (1.2 * n + 2.2 * low) * exp(-t * decay * 2.5);
      const body = sin(tau * pitch * t + 6 * log1p(t * 115)) * exp(-t * decay);
      const slide = (0.41 * n + 0.22 * sin(7900 * t)) * pulse(t, bolt, 255);
      return tanh(snap + body + slide + low * 1.7 * exp(-t * decay * 0.58));
    });
  }
  sound('thud', 2, (t, low, n) =>
    tanh((3 * low + 0.61 * sin(222 * t + 14 * log1p(38 * t))) * exp(-3.7 * t) + n * exp(-25 * t)),
  );

  sound(
    'metal',
    0.34,
    (t, low, n) =>
      (0.5 * n + low) * exp(-106 * t) + (0.19 * sin(7540 * t) + 0.1 * sin(14210 * t)) * exp(-19 * t),
  );
  sound(
    'wood',
    0.23,
    (t, low, n) => (1.7 * low + 0.44 * sin(1120 * t)) * exp(-31 * t) + 0.29 * n * pulse(t, 0.028, 125),
  );
  sound(
    'stone',
    0.27,
    (t, low, n) =>
      (0.64 * n + 1.1 * low) * exp(-66 * t) + n * (0.21 * pulse(t, 0.052, 135) + 0.1 * pulse(t, 0.115, 95)),
  );
  sound(
    'water',
    0.45,
    (t, low, n) =>
      (low + 0.35 * n) * pulse(t, 0.028, 15) + 0.33 * sin(1800 * t + 26000 * t * t) * exp(-31 * t),
  );
  sound(
    'hit',
    0.17,
    (t, low, n) => (low + 0.5 * sin(535 * t)) * exp(-24 * t) + 0.37 * n * pulse(t, 0.012, 180),
  );

  for (const inside of [false, true]) {
    sound(inside ? 'tile' : 'step', 0.31, (t, low, n) => {
      const heel = (low + 0.38 * sin(t * (inside ? 654 : 452) + 2 * log1p(60 * t))) * exp(-31 * t);
      const grit = (low + n * (inside ? 0.07 : 0.16)) * pulse(t, 0.092, inside ? 48 : 28);
      return heel + grit + (inside ? 0.24 * n * exp(-120 * t) : 0);
    });
  }
  sound('cloth', 0.38, (t, low, n) => (low + 0.15 * n) * pulse(t, 0.1, 16));
  sound('click', 0.09, (t, low, n) => (0.1 * n + 0.21 * sin(6910 * t)) * exp(-66 * t));
  // One voice for the whole reload, stretched to the weapon's actual timing.
  sound('reload', 1.8, (t, low, n) => {
    const rustle = pulse(t, 0.18, 11) + pulse(t, 0.83, 9);
    const latch = pulse(t, 0.32, 107) + pulse(t, 1.19, 88) + pulse(t, 1.46, 117);
    const slide = pulse(t, 1.38, 39);
    return (
      (low + 0.12 * n) * rustle +
      (0.41 * n + 0.26 * sin(4930 * t) + low) * latch +
      (low + 0.27 * n + 0.22 * sin(1290 * t)) * slide
    );
  });

  sound(
    'tick',
    0.17,
    (t) => (sin(5530 * t) + 0.22 * sin(11060 * t)) * 0.42 * (1 - exp(-660 * t)) * exp(-28 * t),
  );
  for (const contact of [true, false]) {
    sound(contact ? 'contact' : 'order', 0.32, (t, low, n) => {
      const squelch = (low + 0.11 * n) * (pulse(t, 0.025, 59) + pulse(t, 0.242, 52));
      const a = sin(tau * (contact ? 1180 : 710) * t) * pulse(t, 0.072, 49);
      const b = sin(tau * (contact ? 830 : 1065) * t) * pulse(t, 0.16, 36);
      return tanh(squelch + 0.32 * (a + b));
    });
  }
  return bank;
}
