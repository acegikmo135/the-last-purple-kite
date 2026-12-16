import assert from 'node:assert/strict';
import { airmass, daylight, skyRGB, sunRGB, hue, saturation, scatterChance, EARTH, marsRGB, marsSun, toRGB, sunSpectrum, skySpectrum, tone } from '../src/lib.js';
let n = 0; const t = (name, f) => { f(); n++; console.log('  ok -', name); };
const show = (l, c) => console.log('      ' + l.padEnd(34), c.join(','), 'hue', Math.round(hue(c)));
t('airmass: 1 overhead, about 38 at the horizon', () => { assert.ok(Math.abs(airmass(90) - 1) < 0.01); assert.ok(airmass(0) > 36 && airmass(0) < 40, airmass(0)); assert.ok(airmass(30) > 1.95 && airmass(30) < 2.05); });
t('blue scatters about 5 to 6 times more than red (1/wavelength^4)', () => { const r = Math.pow(700 / 450, 4); assert.ok(r > 5.5 && r < 6.2, r); assert.ok(scatterChance(450) > 2.8 * scatterChance(650)); assert.ok(scatterChance(400) > 5 * scatterChance(700), scatterChance(400) / scatterChance(700)); });
t('noon sky overhead is blue', () => { const c = skyRGB(80, 60, 70, EARTH); show('noon zenith', c); assert.ok(c[2] > c[1] && c[1] > c[0] && hue(c) > 195 && hue(c) < 235, hue(c)); assert.ok(saturation(c) > 0.35); });
t('the horizon is paler than the zenith in daytime', () => { assert.ok(saturation(skyRGB(3, 80, 60, EARTH)) < saturation(skyRGB(80, 80, 60, EARTH))); });
t('the sun is nearly white at noon, orange-red at the horizon', () => { const hi = sunRGB(70).norm, lo = sunRGB(1).norm; show('sun noon', hi.map(v => Math.round(v * 255))); show('sun at horizon', lo.map(v => Math.round(v * 255))); assert.ok(saturation(hi) < 0.35); assert.ok(hue(lo) < 35 && saturation(lo) > 0.8, hue(lo)); });
t('sunset sky next to the sun is orange or red, overhead stays blue-ish and dark', () => { const near = skyRGB(6, 10, 1, EARTH), over = skyRGB(80, 90, 1, EARTH); show('next to setting sun', near); show('overhead at sunset', over); assert.ok(near[0] > near[2] * 1.3 && hue(near) < 40, hue(near)); assert.ok(over[2] >= over[0], 'zenith not red'); assert.ok(Math.max(...over) < Math.max(...skyRGB(80, 60, 70, EARTH)), 'darker than the noon zenith'); });
t('after sunset the sky goes dark', () => { const c = skyRGB(60, 90, -9, EARTH); assert.ok(c.every(v => v < 12), c.join(',')); assert.equal(daylight(-9), 0); });
t('why not violet: with the real sun, the air and the eye the sky is blue; with all three switched off it is purple', () => {
  const on = skyRGB(70, 60, 60, EARTH, { realSun: true, soak: true, eye: true }), off = skyRGB(70, 60, 60, EARTH, { realSun: false, soak: false, eye: false });
  show('all on', on); show('all off', off); assert.ok(hue(on) < 235 && hue(on) > 195, hue(on)); assert.ok(hue(off) > 255 && hue(off) < 300, 'purple ' + hue(off));
  assert.ok(saturation(skyRGB(70, 60, 60, EARTH, { eye: false })) < saturation(on) - 0.1, 'without the eye the blue goes pale'); assert.ok(hue(skyRGB(70, 60, 60, EARTH, { realSun: false })) > hue(on), 'a sun with full violet pushes it toward violet');
});
t('Mars: butterscotch by day, blue glow around the sun at sunset', () => { const day = marsRGB(70, 70, 70), nearSun = marsRGB(3, 6, 2), far = marsRGB(30, 90, 2); show('Mars noon', day); show('Mars next to setting sun', nearSun); show('Mars far from setting sun', far);
  assert.ok(day[0] > day[2] * 1.3 && hue(day) < 50, 'butterscotch ' + hue(day)); assert.ok(nearSun[2] > nearSun[0] * 1.05 && hue(nearSun) > 190, 'blue glow ' + hue(nearSun)); assert.ok(far[0] > far[2], 'away from the sun it stays reddish'); });
t('the green sunset challenge: scattering alone cannot do it, a gas that eats red can', () => {
  let found = false, foundScatterOnly = false;
  for (const absorb of [null, 'red', 'blue']) for (let n = 0; n <= 4; n += 0.5) for (let tau = 0.02; tau <= 0.4; tau += 0.02) { const s = sunRGB(1, { n, tau, absorb }).norm, ok = hue(s) > 85 && hue(s) < 165 && saturation(s) > 0.3; if (ok && absorb === 'red') found = true; if (ok && !absorb) foundScatterOnly = true; }
  assert.equal(foundScatterOnly, false, 'scattering alone never makes green'); assert.equal(found, true, 'with a red-eating gas, green is possible');
});
console.log(n + ' tests passed');
