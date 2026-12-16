// lib.js - a simple, honest model of sky colour. No page code, so it can be tested in node.
// Light is split into 16 colours (400 nm violet ... 700 nm red). Each colour is dimmed and scattered separately.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const BANDS = Array.from({ length: 16 }, (_, i) => 400 + i * 20);
export const rad = d => (d * Math.PI) / 180;

// the sun's light as it reaches the top of the air (relative). Real = a bit short of violet (dark lines in the sun's own atmosphere); flat = equal amounts of every colour.
const SOLAR = [1.0, 1.15, 1.4, 1.6, 1.68, 1.65, 1.6, 1.55, 1.52, 1.5, 1.47, 1.44, 1.4, 1.36, 1.32, 1.28];     // roughly the sunlight that reaches the ground, per colour (AM1.5)
const SOLAR_FLAT = Array(16).fill(1.5);
// extra light lost on the way down for the shortest wavelengths (a small effect)
const SOAK = BANDS.map(l => clamp(0.8 + ((l - 400) / 60) * 0.2, 0.8, 1));

// how much air is in the way? 1 = straight overhead, about 38 at the horizon (Kasten & Young 1989)
export function airmass(elevDeg) { const h = Math.max(elevDeg, 0); return 1 / (Math.sin(rad(h)) + 0.50572 * Math.pow(h + 6.07995, -1.6364)); }
// how much sunlight is left? 1 in the day, fading to 0 by about 7 degrees below the horizon
export const daylight = e => e >= 0 ? 1 : clamp(1 + e / 7, 0, 1) ** 2;

// ---- eye: spectrum -> colour -----------------------------------------------------------------------------------------------
const xb = l => { const a = (l - 442) * (l < 442 ? 0.0624 : 0.0374), b = (l - 599.8) * (l < 599.8 ? 0.0264 : 0.0323), c = (l - 501.1) * (l < 501.1 ? 0.049 : 0.0382); return 0.362 * Math.exp(-0.5 * a * a) + 1.056 * Math.exp(-0.5 * b * b) - 0.065 * Math.exp(-0.5 * c * c); };
const yb = l => { const a = (l - 568.8) * (l < 568.8 ? 0.0213 : 0.0247), b = (l - 530.9) * (l < 530.9 ? 0.0613 : 0.0322); return 0.821 * Math.exp(-0.5 * a * a) + 0.286 * Math.exp(-0.5 * b * b); };
const zb = l => { const a = (l - 437) * (l < 437 ? 0.0845 : 0.0278), b = (l - 459) * (l < 459 ? 0.0385 : 0.0725); return 1.217 * Math.exp(-0.5 * a * a) + 0.681 * Math.exp(-0.5 * b * b); };
const xyz2rgb = (X, Y, Z) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
const CMF = BANDS.map(l => xyz2rgb(xb(l), yb(l), zb(l)));          // the eye: each colour's contribution to linear R, G, B
// "no eye" version: every colour counts as its own pure rainbow colour, all equally bright (so violet is NOT dimmed)
const wl2rgb = l => { let r = 0, g = 0, b = 0; if (l < 440) { r = (440 - l) / 40 * 0.55 + 0.45; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; } else if (l < 510) { g = 1; b = (510 - l) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; } else if (l < 645) { r = 1; g = (645 - l) / 65; } else { r = 1; } return [r, g, b]; };
const FLAT = BANDS.map(wl2rgb);
export function toRGB(spec, eye = true) { const M = eye ? CMF : FLAT; let r = 0, g = 0, b = 0; for (let i = 0; i < 16; i++) { r += spec[i] * M[i][0]; g += spec[i] * M[i][1]; b += spec[i] * M[i][2]; } return [Math.max(0, r), Math.max(0, g), Math.max(0, b)]; }
const srgb = v => { v = clamp(v, 0, 1); return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); };
// brightness goes through a soft exposure curve; the colour (ratios) is kept, with a little extra richness like a photo
export function tone(rgb, k) { const m = Math.max(...rgb); if (m <= 1e-9) return [0, 0, 0]; const L = 0.2126 * rgb[0] / m + 0.7152 * rgb[1] / m + 0.0722 * rgb[2] / m, r = rgb.map(v => Math.max(0, L + 1.3 * (v / m - L))), mr = Math.max(...r) || 1, lev = 1 - Math.exp(-k * m); return r.map(v => srgb((v / mr) * lev)); }
export function hue(rgb) { const [r, g, b] = rgb, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 1e-9) return 0; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; return h < 0 ? h + 360 : h; }
export const saturation = rgb => { const mx = Math.max(...rgb), mn = Math.min(...rgb); return mx <= 0 ? 0 : (mx - mn) / mx; };

// ---- the atmosphere ---------------------------------------------------------------------------------------------------------
// atm: n = how the scattering depends on colour (4 = tiny air molecules: blue scatters most; 0 = big particles: all colours alike),
//      tau = how much stuff there is (0.097 = Earth's air, straight overhead, at 550 nm), absorb = a gas that eats one colour.
export const EARTH = { n: 4, tau: 0.097, absorb: null };
const absorbTau = (kind, l) => !kind ? 0 : kind === 'red' ? 4 * Math.exp(-(((l - 650) / 40) ** 2)) : 4 * Math.exp(-(((l - 450) / 35) ** 2));
export const optical = (atm, l) => atm.tau * Math.pow(550 / l, atm.n) + (atm.absorb ? atm.tau * 2.5 * absorbTau(atm.absorb, l) : 0);
export function sunlight(real = true, soak = true) { return BANDS.map((_, i) => (real ? SOLAR[i] : SOLAR_FLAT[i]) * (soak ? 1 : 1)); }

// the colour of the SUN itself (what is left after crossing the air), as a spectrum
export function sunSpectrum(elev, atm = EARTH, opts = {}) { const m = airmass(elev), I = sunlight(opts.realSun !== false); return BANDS.map((l, i) => I[i] * Math.exp(-optical(atm, l) * m)); }
// the colour of the sky in one direction. el = how high you look, chi = angle away from the sun (both degrees), sunEl = the sun's height.
export function skySpectrum(el, chi, sunEl, atm = EARTH, opts = {}) {
  const real = opts.realSun !== false, soak = opts.soak !== false, I = sunlight(real), mv = airmass(Math.max(el, 1)), ms = airmass(sunEl), c = Math.cos(rad(chi)), day = daylight(sunEl);
  const phase = 0.75 * (1 + c * c), sinv = Math.sin(rad(Math.max(el, 0))), mEff = ms * (0.1 + 0.9 * Math.pow(1 - sinv, 1.5));
  // a little hazy glow near the sun (big particles scatter forward, all colours alike)
  const g = 0.72, hg = (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5) / 12.6, haze = (opts.haze ?? 0.03) * hg * clamp(atm.tau / 0.097, 0, 1);
  return BANDS.map((l, i) => { const t = optical(atm, l), scat = (1 - Math.exp(-t * mv)) * phase, lit = Math.exp(-t * mEff); return day * I[i] * (soak ? SOAK[i] : 1) * (scat * lit + haze * Math.exp(-t * mEff * 0.5)); });
}
export const skyRGB = (el, chi, sunEl, atm, opts = {}) => tone(toRGB(skySpectrum(el, chi, sunEl, atm, opts), opts.eye !== false), opts.k ?? 1.17);
export function sunRGB(elev, atm = EARTH, opts = {}) { const raw = toRGB(sunSpectrum(elev, atm, opts), opts.eye !== false), mx = Math.max(...raw, 1e-9); return { raw, norm: raw.map(v => v / mx), bright: mx }; }

// ---- Mars: thin air, fine red dust ------------------------------------------------------------------------------------------
// Dust is a bit darker in blue, and its blue light is thrown more tightly FORWARD, toward the sun. That makes the sky butterscotch and the glow around the setting sun blue.
export function marsSpectrum(el, chi, sunEl) {
  const mv = airmass(Math.max(el, 1)), ms = airmass(sunEl), day = daylight(sunEl), c = Math.cos(rad(chi)), I = sunlight(true);
  return BANDS.map((l, i) => { const x = (l - 400) / 300, omega = 0.72 + 0.25 * x, g = 0.9 - 0.35 * x, hg = (1 - g * g) / Math.pow(1 + g * g - 2 * g * c, 1.5) / 12.6, tau = 0.55 * (1.04 - 0.08 * x);
    return day * I[i] * omega * (1 - Math.exp(-tau * mv)) * hg * 5.2 * Math.exp(-tau * ms * (0.2 + 0.25 * (1 - Math.sin(rad(Math.max(el, 0)))))); });
}
export function marsRGB(el, chi, sunEl) { return tone(toRGB(marsSpectrum(el, chi, sunEl), true), 3.6); }
export function marsSun(elev) { const ms = airmass(elev), I = sunlight(true), raw = toRGB(BANDS.map((l, i) => { const x = (l - 400) / 300, tau = 0.55 * (1.04 - 0.08 * x); return I[i] * Math.exp(-tau * ms * 0.3); }), true), mx = Math.max(...raw, 1e-9); return raw.map(v => v / mx); }

// ---- photons: does this one bounce? ----------------------------------------------------------------------------------------
export const K_BOX = 0.28;                                        // a box of air: how much stuff a photon must cross
export const scatterChance = l => 1 - Math.exp(-K_BOX * Math.pow(550 / l, 4));
export const wlToCss = l => { const c = wl2rgb(l).map(v => Math.round(255 * Math.pow(clamp(v, 0, 1), 0.8))); return `rgb(${c[0]},${c[1]},${c[2]})`; };
export const wlToRGB = l => wl2rgb(l);
