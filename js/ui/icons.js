/* The few glyphs the interface needs (all plain strokes), and the avatar plates: a coloured square with the player's initial. */
const g24=p=>`<svg class="mi" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I={send:g24('<path d="M3 11l18-8-8 18-2-8z"/>')};
const AVB=['#8c6a4a','#5f7f6b','#6a7f9a','#8a6a86','#9a7a45','#6b6f78','#9a5b57','#5b8a8a'];
const avSvg=(id,name)=>{const i=(+String(id).slice(1)||0)%8;return`<span class="av" style="--a:${AVB[i]}">${esc((String(name||S.name||'?').trim()[0]||'?').toUpperCase())}</span>`};
