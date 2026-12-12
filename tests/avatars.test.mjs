/* Avatar gallery budget: 30 files (a0..a29), each small, the whole set small. Run: node tests/avatars.test.mjs */
import fs from 'node:fs';
const MAX_FILE = 3 * 1024, MAX_TOTAL = 90 * 1024, N = 30;
let total = 0, bad = [];
for (let i = 0; i < N; i++) {
  const f = `img/av/a${i}.svg`;
  if (!fs.existsSync(f)) { bad.push(`${f} is missing`); continue; }
  const b = fs.statSync(f).size; total += b;
  if (b > MAX_FILE) bad.push(`${f} is ${b} bytes (limit ${MAX_FILE})`);
  const s = fs.readFileSync(f, 'utf8');
  if (!s.startsWith('<svg') || /<script|onload=|href=["']http/i.test(s)) bad.push(`${f} is not a plain SVG`);
}
if (fs.readdirSync('img/av').filter(x => x.endsWith('.svg')).length !== N) bad.push(`img/av should hold exactly ${N} avatars`);
if (total > MAX_TOTAL) bad.push(`gallery is ${total} bytes (limit ${MAX_TOTAL})`);
console.log(bad.length ? bad.join('\n') : `ok: ${N} avatars, ${total} bytes in total`);
process.exit(bad.length ? 1 : 0);
