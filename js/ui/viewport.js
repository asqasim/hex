/* Keeps the game steady on phones.
   - Portrait phones play the game sideways (the screen is rotated with CSS). body.rot marks that, and every overlay
     (chat, menu, rooms, dialogs, toasts) lives in #gl, which rotates with it, so nothing opens in the other orientation.
   - The on-screen keyboard must not squash the game. The layout height is remembered while a text field has focus
     (--ah), and only the sheet that holds the field is lifted above the keyboard (--kb, --vt).
   CSS variables set on <html>: --aw / --ah (stable layout size), --kb (keyboard height), --vt (visual viewport offset).
   Classes: body.rot (sideways play), body.sh (short screen: compact game panel), html.kb (keyboard is open). */
const VP = { w: 0, h: 0, typing: false, rot: false };
const isTyping = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit)$/.test(a.type))); };
function fit() {
  const d = document.documentElement, b = document.body, vv = window.visualViewport, iw = innerWidth, ih = innerHeight, typing = isTyping();
  // Remember the full height; while typing the browser may shrink the window, so never follow it down.
  VP.h = (VP.w !== iw || !typing) ? ih : Math.max(VP.h, ih); VP.w = iw; VP.typing = typing;
  VP.rot = iw <= 700 && iw < VP.h && b.classList.contains('ing');
  const sideH = VP.rot ? iw : VP.h;                       // height of the game as the player sees it
  b.classList.toggle('rot', VP.rot); b.classList.toggle('sh', sideH <= 480);
  let kb = 0, vt = 0;
  if (typing && !VP.rot && vv && vv.scale <= 1.01) { vt = Math.max(0, vv.offsetTop); kb = Math.max(0, VP.h - vv.height - vt); }
  d.style.setProperty('--aw', iw + 'px'); d.style.setProperty('--ah', VP.h + 'px');
  d.style.setProperty('--kb', kb + 'px'); d.style.setProperty('--vt', vt + 'px');
  d.classList.toggle('kb', kb > 40);
  if (b.classList.contains('ing') && (scrollY || scrollX)) scrollTo(0, 0);   // iOS pans the page to reveal a field; pan it back
  if (typing) { const m = document.getElementById('chat'); if (m && m.offsetParent) requestAnimationFrame(() => { m.scrollTop = 1e9; }); }
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 120));
addEventListener('focusin', fit);
addEventListener('focusout', () => setTimeout(fit, 60));
if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
fit();
