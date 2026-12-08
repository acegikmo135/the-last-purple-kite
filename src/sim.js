import { rand, pick, shuffle } from './util.js';
// ---------- the simulation (no drawing in here) ----------
// A kite is {c: colour index, d: decoration 0-3, eyes: bool}. A sky is an array of 30 kites.
export const SKY_SIZE = 30;

export const COLORS = [
  { name: 'red',    main: '#ff4d5e', light: '#ff8a96', dark: '#c92a42' },
  { name: 'orange', main: '#ff9a2e', light: '#ffc070', dark: '#c96a0a' },
  { name: 'yellow', main: '#ffd93b', light: '#ffec85', dark: '#c9a000' },
  { name: 'green',  main: '#3ecf6e', light: '#86e8a6', dark: '#1f9a49' },
  { name: 'blue',   main: '#3a9bff', light: '#85c3ff', dark: '#1c66c4' },
  { name: 'pink',   main: '#ff7ac8', light: '#ffb0de', dark: '#c9459a' },
  { name: 'purple', main: '#9b5cf0', light: '#c3a0ff', dark: '#6330b8' },
  { name: 'teal',   main: '#22d3c5', light: '#7ceee4', dark: '#0f9a8f' },
];
export const PURPLE = 6;
export const makeKite = (c, d = 0, eyes = false) => ({ c, d, eyes });
export const PIP = makeKite(PURPLE, 0, true);

// THE rule of the game. Never rigged: every pick is a plain random pick.
export function nextSky(sky, realSky, realCount) {
  const out = [];
  for (let i = 0; i < SKY_SIZE; i++) {
    out.push(i < realCount ? pick(realSky) : pick(sky));
  }
  return out;
}

export const countColor = (sky, c) => sky.filter(k => k.c === c).length;

// 28 common kites (6 colours) + 2 purple Pips, shuffled
export function makeOriginalSky() {
  const counts = [5, 5, 5, 5, 4, 4];
  const sky = [];
  counts.forEach((n, c) => { for (let i = 0; i < n; i++) sky.push(makeKite(c)); });
  sky.push(makeKite(PURPLE, 0, true), makeKite(PURPLE, 0, true));
  return shuffle(sky);
}
// Sandbox: the player's rare design x2, plus the 7 other colours x4 each
export function makeSandboxSky(color, deco) {
  const sky = [makeKite(color, deco, true), makeKite(color, deco, true)];
  for (let c = 0; c < COLORS.length; c++) if (c !== color) for (let i = 0; i < 4; i++) sky.push(makeKite(c));
  return shuffle(sky);
}
// a loose 6x5 scatter of positions (0..1) so the kites do not overlap
export function makeLayout() {
  const pts = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++)
    pts.push({ x: (c + 0.5 + rand(-0.22, 0.22)) / 6, y: (r + 0.5 + rand(-0.2, 0.2)) / 5 });
  return pts;
}
