/* Interface icons are from Lucide (ISC licence, https://lucide.dev), drawn as plain strokes in the current text colour.
   Avatars are a coloured plate with the player's initial. */
const g24=p=>`<svg class="mi" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I={
  hand:g24('<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>'),
  plus:g24('<path d="M5 12h14"/><path d="M12 5v14"/>'),
  bolt:g24('<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'),
  globe:g24('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a14.5 14.5 0 0 1 0 20 14.5 14.5 0 0 1 0-20"/>'),
  cpu:g24('<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>'),
  two:g24('<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M22 21a7 7 0 0 0-4-6.3"/>'),
  help:g24('<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'),
  trophy:g24('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a4 4 0 0 0 4 4M17 6h3v1a4 4 0 0 1-4 4"/>'),
  check:g24('<path d="M20 6 9 17l-5-5" />'),play:g24('<polygon points="6 3 20 12 6 21 6 3" />'),copy:g24('<rect width="14" height="14" x="8" y="8" rx="2" ry="2" />  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />'),share:g24('<circle cx="18" cy="5" r="3" />  <circle cx="6" cy="12" r="3" />  <circle cx="18" cy="19" r="3" />  <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />  <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />'),gear:g24('<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />  <circle cx="12" cy="12" r="3" />'),rooms:g24('<rect width="7" height="7" x="3" y="3" rx="1" />  <rect width="7" height="7" x="3" y="14" rx="1" />  <path d="M14 4h7" />  <path d="M14 9h7" />  <path d="M14 15h7" />  <path d="M14 20h7" />'),exit:g24('<path d="m16 17 5-5-5-5" />  <path d="M21 12H9" />  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />'),x:g24('<path d="M18 6 6 18" />  <path d="m6 6 12 12" />'),menu:g24('<path d="M4 5h16" />  <path d="M4 12h16" />  <path d="M4 19h16" />'),undo:g24('<path d="M9 14 4 9l5-5" />  <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />'),send:g24('<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z" />  <path d="M20.7 3.3 9.34 14.66" />'),chat:g24('<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" />'),lock:g24('<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />  <path d="M7 11V7a5 5 0 0 1 10 0v4" />')};
/* The four computer opponents: an animal each, from easiest to hardest. To change the artwork, replace the files in img/ai/
   (or change the paths here). Any square image works (WebP, PNG, SVG, JPG); transparent backgrounds are fine. */
const AIA=[{lvl:'Easy',name:'Chick',img:'img/ai/chick.webp'},{lvl:'Medium',name:'Fox',img:'img/ai/fox.webp'},{lvl:'Hard',name:'Owl',img:'img/ai/owl.webp'},{lvl:'Expert',name:'Red Panda',img:'img/ai/panda.webp'}];
const aiAv=l=>{const a=AIA[l]||AIA[1];return`<img class="av ai" src="${a.img}" alt="" title="${a.name}" width="40" height="40" draggable="false">`};
/* Player avatars: a fixed gallery of 232 illustrated SVGs (img/av/a0.svg ... a231.svg, built by tools/make-avatars.mjs).
   Players pick one by id; there is no upload. Ids outside the gallery fall back to a0. */
const AV_N=232,AV=Array.from({length:AV_N},(_,i)=>'a'+i);
const avId=id=>{const m=/^a(\d{1,3})$/.exec(id||'');return'a'+(m&&+m[1]<AV_N?+m[1]:0)};
const avSvg=(id,lazy)=>`<img class="av" src="img/av/${avId(id)}.svg" alt="" width="34" height="34" draggable="false"${lazy?' loading="lazy" decoding="async"':''}>`;
