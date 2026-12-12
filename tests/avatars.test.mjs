/* Avatar gallery: every file exists and is small, the whole set stays within budget, and the client and the server agree
   on the gallery size (so a user can only ever pick an existing avatar; there is no upload). Run: node tests/avatars.test.mjs */
import fs from 'node:fs';
const MAX_FILE = 18 * 1024, MAX_TOTAL = 2.5 * 1024 * 1024;
const client = +/const AV_N=(\d+)/.exec(fs.readFileSync('js/ui/icons.js', 'utf8'))[1];
const api = fs.readFileSync('server/api.js', 'utf8'), server = +/const AVATARS = (\d+)/.exec(api)[1];
const bad = []; let total = 0;
if (client !== server) bad.push(`client AV_N (${client}) and server AVATARS (${server}) differ`);
for (let i = 0; i < client; i++) {
  const f = `img/av/a${i}.svg`;
  if (!fs.existsSync(f)) { bad.push(`${f} is missing`); continue; }
  const s = fs.readFileSync(f, 'utf8'), b = Buffer.byteLength(s); total += b;
  if (b > MAX_FILE) bad.push(`${f} is ${b} bytes (limit ${MAX_FILE})`);
  if (!s.startsWith('<svg') || /<script|onload=|<image|href=["']http/i.test(s)) bad.push(`${f} is not a plain SVG`);
}
const files = fs.readdirSync('img/av').filter(x => x.endsWith('.svg')).length;
if (files !== client) bad.push(`img/av holds ${files} avatars, expected ${client}`);
if (total > MAX_TOTAL) bad.push(`gallery is ${total} bytes (limit ${MAX_TOTAL})`);
/* the server's check, taken from its own source: only a0 .. a{N-1} are accepted */
const valid = new Function('AVATARS', `return ${/const validAvatar = (.*);/.exec(api)[1]}`)(server);
for (const [id, want] of [['a0', 1], ['a' + (server - 1), 1], ['a' + server, 0], ['a999', 0], ['a-1', 0], ['x1', 0], ['', 0], ['a1.svg', 0], ['../a1', 0], [null, 0], [{}, 0]])
  if (!!valid(id) !== !!want) bad.push(`server validAvatar(${JSON.stringify(id)}) should be ${!!want}`);
console.log(bad.length ? bad.join('\n') : `ok: ${client} avatars, ${(total / 1024).toFixed(0)} KB in total, client and server agree, only gallery ids accepted`);
process.exit(bad.length ? 1 : 0);
