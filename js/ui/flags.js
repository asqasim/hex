/* Country flags. Profiles store the country name; every list shows its flag instead, with the name on hover (and on tap,
   for touch screens). Flags are emoji; the bundled "Twemoji Country Flags" font (see css/base.css) makes them render on
   Windows too, where the system font has none. */
const CC = { Pakistan: 'PK', India: 'IN', Japan: 'JP', Germany: 'DE', Brazil: 'BR', Spain: 'ES', USA: 'US', UK: 'GB' };
const flag = c => { const k = CC[c]; return k ? `<span class="fl" role="img" title="${esc(c)}" aria-label="${esc(c)}">${String.fromCodePoint(...[...k].map(ch => 127397 + ch.charCodeAt(0)))}</span>` : ''; };
document.addEventListener('click', e => { const f = e.target.closest && e.target.closest('.fl'); if (f) toast(f.title); });
