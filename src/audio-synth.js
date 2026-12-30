// Bake the instruments once. Keep noise local to the bank: opening a menu
// shouldn't consume thousands of random numbers from the simulation.
export const tau = 2 * Math.PI;

export function sample(ctx, seconds, wave, { rate = 32000, stereo = false, loop = false } = {}) {
  const frames = Math.ceil(seconds * rate);
  const buffer = ctx.createBuffer(stereo ? 2 : 1, frames, rate);
  const overlap = loop ? Math.floor(rate * 0.12) : 0;
  for (let side = 0; side < buffer.numberOfChannels; side++) {
    const out = buffer.getChannelData(side);
    let seed = frames + 2311 * side;
    let low = 0;
    for (let i = 0; i < frames + overlap; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const noise = seed / 2 ** 31;
      low += 0.11 * (noise - low);
      const value = wave(i / rate, low, noise, side);
      if (i < frames) out[i] = loop ? value : value * Math.min(1, (frames - i) / (0.012 * rate));
      else {
        // Fold a short equal-power crossfade into the head of a looping bed.
        const j = i - frames;
        const angle = (j / overlap) * (Math.PI / 2);
        out[j] = value * Math.cos(angle) + out[j] * Math.sin(angle);
      }
    }
  }
  return buffer;
}

export function voice(ctx, output, buffer, volume, { when = ctx.currentTime, rate = 1, loop = false } = {}) {
  const source = ctx.createBufferSource();
  const amp = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.loop = loop;
  amp.gain.value = volume;
  source.connect(amp).connect(output);
  const sound = { source, gain: amp.gain };
  source.onended = () => {
    source.disconnect();
    amp.disconnect();
    sound.onend?.();
  };
  source.start(when);
  return sound;
}

export function fade(ctx, sound, seconds = 0.04) {
  const now = ctx.currentTime;
  const { gain, source } = sound;
  sound.onend = null;
  const level = gain.value;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(level, now);
  gain.linearRampToValueAtTime(0, now + seconds);
  source.stop(now + seconds);
}
