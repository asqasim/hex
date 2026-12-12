/* Builds the player avatar gallery: img/av/a0.svg ... a{N-1}.svg.
   Style: DiceBear "Open Peeps" (CC0 1.0, no attribution needed; DiceBear code is MIT; Open Peeps by Pablo Stanley). They are generated
   here, once, and shipped as static files, so the game never calls an outside service and every avatar is a fixed, size-checked file.
   Players can only choose one of these by id; there is no upload.

   Usage (from the project folder):
     npm i --no-save @dicebear/core @dicebear/collection svgo && node tools/make-avatars.mjs
   To get more avatars raise POOL (every seed is a new combination); to drop ugly ones add the seed number to REJECT.
   After changing the count, set AV_N in js/ui/icons.js and AVATARS in server/api.js to the number this script prints
   (tests/avatars.test.mjs checks that they agree). */
import { createAvatar } from '@dicebear/core';
import { openPeeps } from '@dicebear/collection';
import { optimize } from 'svgo';
import fs from 'node:fs';

const POOL = 240;                                      // seeds 0 .. POOL-1 are tried
const REJECT = new Set([3, 18, 104, 111, 114, 149, 176, 231]);   // reviewed by eye: odd "bear hair" heads
const BG = ['3a4a6b', '5a3d6b', '2f6b5a', '6b4a2f', '6b2f45', '2f5a6b', '5a6b2f', '6b5a2f'];   // muted, fit the dark UI
const FACES = ['awe', 'calm', 'cheeky', 'contempt', 'cute', 'driven', 'eatingHappy', 'explaining', 'eyesClosed', 'lovingGrin1', 'lovingGrin2',
  'serious', 'smile', 'smileBig', 'smileLOL', 'smileTeethGap', 'solemn', 'suspicious'];   // friendly or cool faces only (no rage / fear / monster)
const MAX_FILE = 18 * 1024, MAX_TOTAL = 2.5 * 1024 * 1024;   // size budget: per avatar and for the whole gallery

fs.mkdirSync('img/av', { recursive: true });
for (const f of fs.readdirSync('img/av')) if (f.endsWith('.svg')) fs.unlinkSync('img/av/' + f);
const opt = { multipass: true, plugins: [{ name: 'preset-default', params: { overrides: { convertPathData: { floatPrecision: 1 }, cleanupNumericValues: { floatPrecision: 1 } } } }] };
let n = 0, total = 0;
for (let seed = 0; seed < POOL; seed++) {
  if (REJECT.has(seed)) continue;
  const raw = createAvatar(openPeeps, { seed: 'hexgems-' + seed, backgroundColor: BG, face: FACES, maskProbability: 0, accessoriesProbability: 25, facialHairProbability: 15 }).toString();
  const svg = optimize(raw, opt).data;
  if (svg.length > MAX_FILE) throw new Error(`seed ${seed} is ${svg.length} bytes, over the ${MAX_FILE} limit (add it to REJECT)`);
  fs.writeFileSync(`img/av/a${n++}.svg`, svg); total += svg.length;
}
if (total > MAX_TOTAL) throw new Error(`gallery is ${total} bytes, over the ${MAX_TOTAL} limit`);
console.log(`${n} avatars, ${total} bytes in total. Set AV_N = ${n} (js/ui/icons.js) and AVATARS = ${n} (server/api.js).`);
