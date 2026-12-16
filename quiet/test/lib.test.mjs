import assert from 'node:assert/strict';
import { sumLoudness, beatRate, residual, dB, ancGain, cushion, sourceLeft, totalLeft, puzzleLeft, wrap } from '../src/lib.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('  ok -', name); };
t('in step = loudest, upside down = silence', () => { assert.ok(Math.abs(sumLoudness(1, 1, 0) - 1) < 1e-9); assert.ok(sumLoudness(1, 1, 180) < 1e-9); assert.ok(Math.abs(sumLoudness(1, 1, 90) - Math.SQRT1_2) < 1e-9); });
t('beat rate is the difference of the two pitches', () => { assert.equal(beatRate(440, 443.5), 3.5); });
t('a perfect, instant flip makes silence; a flip that is late by half a wave makes it LOUDER', () => {
  assert.ok(residual(500, 0) < 1e-9); const f = 1500, half = 1 / (2 * f); assert.ok(Math.abs(residual(f, half) - 2) < 1e-9, 'twice as loud'); assert.ok(dB(residual(f, half)) > 5.9);
});
t('the same delay is fine for low sounds and bad for high ones', () => { const d = 0.0003; assert.ok(residual(100, d) < 0.25, '100 Hz ' + residual(100, d)); assert.ok(residual(1500, d) > 1.5, '1500 Hz ' + residual(1500, d)); });
t('headphones back off above about 1 kHz', () => { assert.equal(ancGain(300), 1); assert.equal(ancGain(2000), 0); assert.ok(ancGain(1100) > 0 && ancGain(1100) < 1); assert.ok(cushion(100) > 0.99 && cushion(5000) < 0.25); });
t('noise cancelling kills the engine, barely touches the chatter; cushions help the rest', () => {
  const none = { anc: false, cushions: false }, anc = { anc: true, cushions: false }, both = { anc: true, cushions: true };
  assert.ok(sourceLeft('engine', anc) < 0.12, 'engine ' + sourceLeft('engine', anc)); assert.ok(sourceLeft('chatter', anc) > 0.6, 'chatter ' + sourceLeft('chatter', anc));
  assert.ok(sourceLeft('chatter', both) < 0.5, 'chatter+cushions ' + sourceLeft('chatter', both)); assert.ok(sourceLeft('fan', both) < 0.25, 'fan ' + sourceLeft('fan', both)); assert.equal(sourceLeft('fan', anc) > 0.95, true);
  const on = { engine: true, chatter: true, fan: true }; assert.equal(totalLeft(on, none), 1); assert.ok(totalLeft(on, both) < 0.35, 'all ' + totalLeft(on, both)); assert.ok(totalLeft(on, anc) > 0.55 && totalLeft(on, anc) < 0.8, 'anc only ' + totalLeft(on, anc));
});
t('the puzzle: a perfect anti-tone is silence, no anti-tone is no change', () => {
  const noise = [{ amp: 0.8, phase: 40 }, { amp: 0.5, phase: 250 }]; assert.ok(Math.abs(puzzleLeft(noise, [{ amp: 0, phase: 0 }, { amp: 0, phase: 0 }]) - 1) < 1e-9);
  assert.ok(puzzleLeft(noise, [{ amp: 0.8, phase: 220 }, { amp: 0.5, phase: 70 }]) < 1e-9);
  assert.ok(puzzleLeft(noise, [{ amp: 0.8, phase: 226 }, { amp: 0.5, phase: 66 }]) < 0.1, 'a few degrees off is still good');
});
t('wrap keeps angles in 0..360', () => { assert.equal(wrap(-10), 350); assert.equal(wrap(370), 10); });
console.log(n + ' tests passed');
