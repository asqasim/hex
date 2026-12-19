/* Interface icons are from Lucide (ISC licence, https://lucide.dev), drawn as plain strokes in the current text colour.
   Avatars are a coloured plate with the player's initial. */
/* Interface icons: chunky filled glyphs with a few darker details, drawn for this game (stroke/fill follow the text colour,
   .d / .dk are the dark detail marks, see css/skin.css). */
const g24=p=>`<svg class="mi" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${p}</svg>`;
const I={
  hand:g24('<path d="M18 11V6a2 2 0 0 0-4 0v1M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>'),
  plus:g24('<path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z"/>'),
  bolt:g24('<path d="M13.6 1.8 4 13.6h6.3L8.9 22.2 20 9.8h-6.6z"/>'),
  globe:g24('<circle cx="12" cy="12" r="10"/><path class="d" d="M2.5 12h19M12 2.3c3.6 3.2 3.6 16.2 0 19.4M12 2.3c-3.6 3.2-3.6 16.2 0 19.4"/>'),
  cpu:g24('<rect x="4" y="7.5" width="16" height="13" rx="4"/><rect x="1.5" y="11.5" width="2.5" height="5" rx="1"/><rect x="20" y="11.5" width="2.5" height="5" rx="1"/><path d="M12 7.5V4"/><circle cx="12" cy="3.2" r="1.8"/><circle class="dk" cx="9" cy="13.6" r="1.9"/><circle class="dk" cx="15" cy="13.6" r="1.9"/><path class="d" d="M9.6 17.6h4.8"/>'),
  two:g24('<circle cx="8.5" cy="7.5" r="3.8"/><path d="M1.5 20.5c0-4 3-6.8 7-6.8s7 2.8 7 6.8z"/><circle cx="17.2" cy="8.4" r="3"/><path d="M17 13.9c3.4 0 5.5 2.2 5.5 5.6v1h-5.3c0-2.7-.7-4.7-2-6.1.5-.3 1.1-.5 1.8-.5z"/>'),
  help:g24('<circle cx="12" cy="12" r="10"/><path class="d" style="stroke-width:2.3" d="M8.7 9.4a3.4 3.4 0 0 1 6.6 1c0 2.3-3.3 2.7-3.3 4.5"/><circle class="dk" cx="12" cy="18" r="1.4"/>'),
  trophy:g24('<path d="M6.5 3h11v6.2a5.5 5.5 0 0 1-11 0z"/><path d="M6.5 5H3v2.2c0 2.2 1.6 3.8 4 4.2M17.5 5H21v2.2c0 2.2-1.6 3.8-4 4.2" fill="none" stroke-width="2"/><path d="M10.4 14.4h3.2V18h-3.2z"/><rect x="7" y="18" width="10" height="3.2" rx="1.2"/>'),
  check:g24('<path d="M4.5 12.8 9.6 18 19.5 6.5" fill="none" stroke-width="4"/>'),
  play:g24('<path d="M7 4v16l13-8z"/>'),
  copy:g24('<rect x="8.5" y="8.5" width="12.5" height="12.5" rx="3"/><path d="M15.5 5.2V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8.5a2 2 0 0 0 2 2h.2" fill="none" stroke-width="2.4"/>'),
  share:g24('<circle cx="18" cy="5" r="3.2"/><circle cx="6" cy="12" r="3.2"/><circle cx="18" cy="19" r="3.2"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" fill="none" stroke-width="2.4"/>'),
  gear:g24('<path fill-rule="evenodd" d="M10.43 4.26 L10.65 1.69 L13.35 1.69 L13.57 4.26 L16.36 5.42 L18.34 3.75 L20.25 5.66 L18.58 7.64 L19.74 10.43 L22.31 10.65 L22.31 13.35 L19.74 13.57 L18.58 16.36 L20.25 18.34 L18.34 20.25 L16.36 18.58 L13.57 19.74 L13.35 22.31 L10.65 22.31 L10.43 19.74 L7.64 18.58 L5.66 20.25 L3.75 18.34 L5.42 16.36 L4.26 13.57 L1.69 13.35 L1.69 10.65 L4.26 10.43 L5.42 7.64 L3.75 5.66 L5.66 3.75 L7.64 5.42Z M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z"/>'),
  rooms:g24('<path d="M5 21V4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5V21z"/><circle class="dk" cx="15.2" cy="12.5" r="1.4"/><path d="M2.5 21h19" fill="none" stroke-width="2.4"/>'),
  exit:g24('<path d="M4 3.5h8a1 1 0 0 1 1 1V8h-2.5V6H6v12h4.5v-2H13v3.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M12 7.5l6 4.5-6 4.5v-2.6H8.5v-3.8H12z"/>'),
  x:g24('<path d="M6 6l12 12M18 6 6 18" fill="none" stroke-width="4"/>'),
  menu:g24('<rect x="3" y="4.4" width="18" height="3.6" rx="1.8"/><rect x="3" y="10.2" width="18" height="3.6" rx="1.8"/><rect x="3" y="16" width="18" height="3.6" rx="1.8"/>'),
  undo:g24('<path d="M9 7.5h6a4.8 4.8 0 0 1 0 9.6H8" fill="none" stroke-width="3.4"/><path d="M10.5 2.8 4 7.5l6.5 4.7z"/>'),
  send:g24('<path d="M21.5 2.5 2.8 10.2l6.6 2.4 2.4 6.6z"/><path class="d" d="M9.4 12.6l12-10"/>'),
  chat:g24('<path d="M4.5 3.5h15A2.5 2.5 0 0 1 22 6v9a2.5 2.5 0 0 1-2.5 2.5H12L6.5 21.5v-4h-2A2.5 2.5 0 0 1 2 15V6a2.5 2.5 0 0 1 2.5-2.5z"/><circle class="dk" cx="7.6" cy="10.5" r="1.3"/><circle class="dk" cx="12" cy="10.5" r="1.3"/><circle class="dk" cx="16.4" cy="10.5" r="1.3"/>'),
  lock:g24('<rect x="4.5" y="10.5" width="15" height="11" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke-width="2.8"/><circle class="dk" cx="12" cy="15.8" r="1.5"/>'),
  moves:g24('<rect x="3" y="3.5" width="18" height="17" rx="3.5"/><path class="d" style="stroke-width:2" d="M7.2 8.4h9.6M7.2 12h9.6M7.2 15.6h5.4"/>'),
};
/* The four computer opponents: an animal each, from easiest to hardest. To change the artwork, replace the files in img/ai/
   (or change the paths here). Any square image works (WebP, PNG, SVG, JPG); transparent backgrounds are fine. */
const AIA=[{lvl:'Easy',name:'Chick',img:'img/ai/chick.webp'},{lvl:'Medium',name:'Fox',img:'img/ai/fox.webp'},{lvl:'Hard',name:'Owl',img:'img/ai/owl.webp'},{lvl:'Expert',name:'Red Panda',img:'img/ai/panda.webp'}];
const aiAv=l=>{const a=AIA[l]||AIA[1];return`<img class="av ai" src="${a.img}" alt="" title="${a.name}" width="40" height="40" draggable="false">`};
/* Player avatars: a fixed gallery of 232 illustrated SVGs (img/av/a0.svg ... a231.svg, built by tools/make-avatars.mjs).
   Players pick one by id; there is no upload. Ids outside the gallery fall back to a0. */
const AV_N=232,AV=Array.from({length:AV_N},(_,i)=>'a'+i);
const avId=id=>{const m=/^a(\d{1,3})$/.exec(id||'');return'a'+(m&&+m[1]<AV_N?+m[1]:0)};
const avSvg=(id,lazy)=>`<img class="av" src="img/av/${avId(id)}.svg" alt="" width="34" height="34" draggable="false"${lazy?' loading="lazy" decoding="async"':''}>`;
