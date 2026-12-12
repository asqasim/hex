/* Builds the player avatar gallery: img/av/a0.svg ... a29.svg.
   Style: DiceBear "Pixel Art" (CC0 1.0, no attribution needed; DiceBear code is MIT). They are generated here, once, and shipped as
   static files, so the game never calls an outside service and every avatar is a fixed, size-checked file.
   Usage (from the project folder):  npm i --no-save @dicebear/core @dicebear/collection svgo && node tools/make-avatars.mjs
   To change the gallery edit SEEDS (each number is a "hexgems-N" seed; open the preview the script prints to choose). */
import { createAvatar } from '@dicebear/core';
import { pixelArt } from '@dicebear/collection';
import { optimize } from 'svgo';
import fs from 'node:fs';

const SEEDS = [0, 2, 3, 5, 8, 10, 13, 14, 16, 18, 19, 22, 23, 26, 28, 30, 33, 34, 35, 36, 38, 39, 41, 44, 49, 50, 54, 57, 58, 67];
const BG = ['3a4a6b', '5a3d6b', '2f6b5a', '6b4a2f', '6b2f45', '2f5a6b', '5a6b2f', '6b5a2f'];   // muted, fit the dark UI
const MAX_FILE = 3 * 1024, MAX_TOTAL = 90 * 1024;   // size budget: per avatar and for the whole gallery

fs.mkdirSync('img/av', { recursive: true });
let total = 0;
SEEDS.forEach((n, i) => {
  const raw = createAvatar(pixelArt, { seed: 'hexgems-' + n, backgroundColor: BG }).toString();
  const svg = optimize(raw, { multipass: true, plugins: ['preset-default'] }).data;
  if (svg.length > MAX_FILE) throw new Error(`a${i}.svg is ${svg.length} bytes, over the ${MAX_FILE} limit`);
  fs.writeFileSync(`img/av/a${i}.svg`, svg); total += svg.length;
});
if (total > MAX_TOTAL) throw new Error(`gallery is ${total} bytes, over the ${MAX_TOTAL} limit`);
console.log(`${SEEDS.length} avatars, ${total} bytes in total (largest file limit ${MAX_FILE}, gallery limit ${MAX_TOTAL})`);
