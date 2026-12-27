/** The sounds of the paper theatre, made from sine waves and noise. Quiet on purpose: the voices are what matters. */
export const RATE = 24_000;
const TAU = Math.PI * 2;

/** The same "random" numbers every time, so a rebuild gives the same file. */
let seed = 7;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const blank = (ms) => new Float32Array(Math.round((ms / 1000) * RATE));
const make = (ms, f) => blank(ms).map((_, i) => f(i / RATE, i / ((ms / 1000) * RATE)));
/** Rises and falls smoothly over the whole length. `p` is 0 to 1. */
const hump = (p) => Math.sin(Math.PI * p) ** 2;
/** A tone that glides from one pitch to another without clicks. */
function glide(ms, a, b, shape) {
  let phase = 0;
  return make(ms, (_, p) => {
    phase += (TAU * (a + (b - a) * p)) / RATE;
    return Math.sin(phase) * shape(p);
  });
}
const strike = (f, decay, gain) => (t) => Math.sin(TAU * f * t) * Math.exp(-t / decay) * gain;
/** A struck bell: the note, two quiet overtones, a soft start. */
const bell = (f, ms, decay, gain) => make(ms, (t) => Math.min(1, t / 0.004) * (strike(f, decay, 1)(t) + strike(f * 2, decay * 0.5, 0.25)(t) + strike(f * 3, decay * 0.25, 0.1)(t)) * gain);

/** Noise between two pitches: a high cut and a low cut, one pole each, run twice. */
function hiss(ms, low, high, shape) {
  let [a, b, c, d] = [0, 0, 0, 0];
  const cut = (f) => 1 - Math.exp((-TAU * f) / RATE);
  return make(ms, (_, p) => {
    const [lo, hi] = [typeof low === "function" ? low(p) : low, typeof high === "function" ? high(p) : high];
    a += cut(hi) * (rand() * 2 - 1 - a);
    b += cut(hi) * (a - b);
    c += cut(lo) * (b - c);
    d += cut(lo) * (b - c - d);
    return (b - c - d) * shape(p);
  });
}
function mix(ms, ...parts) {
  const out = blank(ms);
  for (const [sound, at = 0, gain = 1] of parts) {
    const from = Math.round((at / 1000) * RATE);
    for (let i = 0; i < sound.length && from + i < out.length; i++) out[from + i] += sound[i] * gain;
  }
  return out;
}

/** Hyōshigi: two blocks of hard wood, struck together. The sound that opens every kamishibai. */
const clap = (gain = 0.2) => mix(260, [make(200, (t) => strike(1480, 0.035, 0.6)(t) + strike(2230, 0.022, 0.5)(t) + strike(3190, 0.012, 0.35)(t)), 0, gain], [hiss(8, 800, 9000, (p) => 1 - p), 0, gain * 2]);
const step = () => mix(90, [make(80, (t) => strike(170, 0.022, 0.5)(t)), 0, 0.2], [hiss(22, 300, 2200, (p) => 1 - p), 0, 0.22]);

export const SOUNDS = {
  clap: () => clap(),
  // Slow, then faster and faster, then one last one.
  clappers: () => mix(3200, ...[0, 560, 1010, 1370, 1660, 1890, 2070, 2210, 2320].map((at, i) => [clap(0.1 + i * 0.008), at]), [clap(0.2), 2780]),
  steps: () => mix(2100, ...Array.from({ length: 9 }, (_, i) => [step(), i * 225, i % 2 ? 0.8 : 1])),
  hop: () => glide(130, 330, 690, (p) => 0.13 * (1 - p) * Math.min(1, p * 12)),
  pop: () => glide(70, 480, 980, (p) => 0.14 * (1 - p) * Math.min(1, p * 10)),
  up: () => mix(620, [glide(560, 480, 1350, (p) => 0.06 * hump(p))], [hiss(560, (p) => 300 + 900 * p, (p) => 900 + 2600 * p, (p) => 0.3 * hump(p))]),
  down: () => mix(620, [glide(540, 1350, 460, (p) => 0.06 * hump(p))], [hiss(540, (p) => 1200 - 900 * p, (p) => 3500 - 2600 * p, (p) => 0.26 * hump(p))]),
  thud: () => mix(260, [glide(200, 130, 58, (p) => 0.34 * (1 - p) ** 2)], [hiss(40, 100, 900, (p) => 1 - p), 0, 0.3]),
  leaves: () => mix(1100, ...[0, 140, 230, 420, 520, 700].map((at, i) => [hiss(180 + 40 * (i % 3), 2400, 7000, (p) => 0.28 * hump(p) * (0.6 + rand() * 0.4)), at])),
  birds: () => mix(1700, ...[0, 120, 240, 780, 880, 1330].map((at, i) => [glide(75, 2900 + 220 * (i % 3), 3700 + 160 * (i % 2), (p) => 0.035 * hump(p)), at])),
  doorbell: () => mix(1500, [bell(1318.5, 700, 0.22, 0.11)], [bell(1046.5, 1100, 0.34, 0.12), 340]),
  beep: () => make(95, (t, p) => Math.sin(TAU * 1960 * t) * 0.06 * Math.min(1, p * 20, (1 - p) * 20)),
  ping: () => bell(2093, 1500, 0.42, 0.13),
  // A stomach that has waited long enough.
  tummy: () => {
    let phase = 0;
    return make(950, (t, p) => {
      phase += (TAU * (74 + 26 * Math.sin(TAU * 2.1 * t) + 12 * Math.sin(TAU * 9 * t))) / RATE;
      return (Math.sin(phase) + 0.5 * Math.sin(phase * 2) + 0.35 * Math.sin(phase * 3) + 0.2 * Math.sin(phase * 5)) * 0.17 * hump(p) * (0.65 + 0.35 * Math.sin(TAU * 13 * t));
    });
  },
  shiver: () => make(520, (t, p) => Math.sin(TAU * (Math.sin(TAU * 15 * t) > 0 ? 2200 : 1850) * t) * 0.032 * hump(p)),
  announce: () => mix(1500, ...[523.3, 659.3, 784, 1046.5].map((f, i) => [bell(f, 900, 0.26, 0.1), i * 260])),
  train: () =>
    mix(
      3000,
      [hiss(2500, 40, (p) => 260 + 500 * hump(p), (p) => 0.9 * Math.sin(Math.PI * Math.min(1, p * 1.05)) ** 1.5)],
      // Wheels over the joints in the rail, slower and slower.
      ...[0, 110, 420, 540, 900, 1040, 1480, 1650].map((at) => [mix(90, [make(80, (t) => strike(240, 0.018, 0.5)(t) + strike(610, 0.01, 0.3)(t)), 0, 0.3]), at + 250]),
      [hiss(420, 1500, 6000, (p) => 0.16 * (1 - p) * Math.min(1, p * 14)), 2350],
    ),
  doors: () => mix(1300, [bell(880, 500, 0.16, 0.08)], [bell(698.5, 600, 0.2, 0.08), 230], [hiss(520, 1200, 5200, (p) => 0.17 * (1 - p) ** 1.5 * Math.min(1, p * 10)), 520]),
  waves: () => mix(5200, [hiss(2900, 120, 1300, (p) => 0.34 * hump(p ** 0.7))], [hiss(2900, 120, 1100, (p) => 0.28 * hump(p ** 0.7)), 2200]),
  snore: () => mix(1700, [hiss(650, 260, 700, (p) => 0.3 * p * Math.min(1, (1 - p) * 8) * 1.2)], [glide(720, 560, 470, (p) => 0.035 * hump(p)), 800]),
};
