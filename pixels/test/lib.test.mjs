import assert from 'node:assert/strict';
import { toBits, fromBits, bitString, hex2, fmtBytes, quantize, colourGap, sampleSunset, rawSize, HEART, gridMatch, dct8, idct8, jpegLike, sunsetGray, videoFrame, changedPixels, FRAMES } from '../src/lib.js';
let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok - ' + name); };

test('bits: 37 is 00100101 and back again', () => { assert.deepEqual(toBits(37), [0, 0, 1, 0, 0, 1, 0, 1]); for (let v = 0; v < 256; v++) assert.equal(fromBits(toBits(v)), v); assert.equal(bitString(5), '00000101'); assert.equal(hex2(228), 'E4'); });
test('sizes read well', () => { assert.equal(fmtBytes(512), '512 bytes'); assert.equal(fmtBytes(3072), '3.1 KB'); assert.equal(fmtBytes(373e6), '373 MB'); });
test('quantize: 1 bit is black or white, 8 bits changes nothing', () => { assert.equal(quantize(100, 1), 0); assert.equal(quantize(200, 1), 255); for (let v = 0; v < 256; v += 17) assert.equal(quantize(v, 8), v); assert.equal(new Set([...Array(256).keys()].map(v => quantize(v, 2))).size, 4); });
test('the picture is exact at any size and more pixels cost more', () => { const a = sampleSunset(8), b = sampleSunset(64); assert.equal(a.length, 8 * 8 * 4); assert.ok(rawSize(64) > rawSize(8)); assert.equal(rawSize(32), 3072); assert.equal(sampleSunset(32, 1).every((v, i) => i % 4 === 3 ? v === 255 : v === 0 || v === 255), true); assert.notDeepEqual([...a.slice(0, 40)], [...b.slice(0, 40)]); });
test('colour gap', () => { assert.equal(colourGap([1, 2, 3], [1, 2, 3]), 0); assert.equal(colourGap([0, 0, 0], [5, 40, 9]), 40); });
test('heart is 64 bits and matches itself', () => { assert.equal(HEART.flat().length, 64); assert.equal(gridMatch(HEART, HEART), 64); });
test('the cosine transform round-trips', () => { const b = Float64Array.from({ length: 64 }, (_, i) => Math.sin(i) * 90); const r = idct8(dct8(b)); b.forEach((v, i) => assert.ok(Math.abs(v - r[i]) < 1e-9)); });
test('compression: throwing away more keeps fewer numbers and looks worse', () => {
  const g = sunsetGray(64); let prevKept = 1e9, prevErr = -1;
  for (const t of [0, 25, 50, 75, 90, 99]) { const r = jpegLike(g, 64, t); let e = 0; g.forEach((v, i) => { e += (v - r.out[i]) ** 2; }); e = Math.sqrt(e / g.length); assert.ok(r.kept <= prevKept, 'kept never grows'); assert.ok(e >= prevErr - 0.5, 'error never shrinks'); prevKept = r.kept; prevErr = e; }
  assert.ok(jpegLike(g, 64, 0).saved < 0.5 && jpegLike(g, 64, 0).kept > 1500, 'full quality keeps lots');
  const hi = jpegLike(g, 64, 85); assert.ok(hi.saved > 0.75, 'a lot can be thrown away: ' + hi.saved); let e = 0; g.forEach((v, i) => { e += (v - hi.out[i]) ** 2; }); assert.ok(Math.sqrt(e / g.length) < 22, 'and it still looks like the picture');
  console.log('     saved: ' + [0, 25, 50, 75, 85, 99].map(t => Math.round(jpegLike(g, 64, t).saved * 100) + '%').join(' '));
});
test('video: only a little changes from one frame to the next', () => { let tot = 0; for (let f = 0; f < FRAMES; f++) tot += changedPixels(videoFrame(f), videoFrame(f + 1)); const avg = tot / FRAMES; assert.ok(avg > 8 && avg < 220, 'avg changed ' + avg); assert.equal(changedPixels(videoFrame(0), videoFrame(FRAMES)), 0, 'it loops'); console.log('     changed per frame (of 1024): ' + Math.round(avg)); });
console.log(n + ' tests passed');
