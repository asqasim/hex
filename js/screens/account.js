/* Email account dialogs: sign in, create account, reset password with the recovery code,
   and the one-time recovery code screen. The password is stretched in the browser (see kdf). */
let AM = 'in';   // 'in' | 'up' | 'reset'
function authDialog(mode) {
  AM = mode || 'in';
  const up = AM == 'up', rs = AM == 'reset', name = /^Guest\d+$/.test(S.name) ? '' : S.name;
  modal('au', rs ? 'Reset password' : up ? 'Create account' : 'Sign in', `${rs ? '' : `<div class="seg"><button class="${up ? '' : 'p'}" onclick="authDialog('in')">Sign in</button><button class="${up ? 'p' : ''}" onclick="authDialog('up')">Create account</button></div>`}<label>Email</label><input id="ae" type="email" autocomplete="email" onkeydown="if(event.key=='Enter')authGo()">${rs ? '<label>Recovery code</label><input id="ac" placeholder="XXXX-XXXX-XXXX-XXXX" autocapitalize="characters">' : ''}${up ? `<label>Display name</label><input id="an" maxlength="20" value="${esc(name)}" placeholder="Shown to other players">` : ''}<label>${rs ? 'New password' : 'Password'}</label><input id="ap" type="password" autocomplete="${up || rs ? 'new-password' : 'current-password'}" placeholder="${AM == 'in' ? '' : 'At least 8 characters'}" onkeydown="if(event.key=='Enter')authGo()"><p class="err" id="aerr"></p><button class="g3d p wide" id="ago" onclick="authGo()">${rs ? 'Reset password' : up ? 'Create account' : 'Sign in'}</button>${AM == 'in' ? '<p class="mdl-f"><a href="#" onclick="authDialog(\'reset\');return false">Forgot your password?</a></p>' : ''}`);
  $('#ae').focus();
}
async function authGo() {
  const email = $('#ae').value.trim().toLowerCase(), pw = $('#ap').value, err = t => { $('#aerr').textContent = t; }, btn = $('#ago'), label = btn.textContent;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err('Enter a valid email address.');
  if (AM != 'in' && pw.length < 8) return err('Use at least 8 characters.');
  if (!pw || pw.length > 128) return err('Enter your password.');
  btn.disabled = true; btn.textContent = 'Please wait…'; err('');
  try {
    let rec = null;
    if (AM == 'in') await API.loginEmail(email, pw);
    else if (AM == 'up') rec = await API.register(email, pw, $('#an').value);
    else rec = await API.reset(email, $('#ac').value.trim().toUpperCase(), pw);
    closeModal('au'); toast(AM == 'in' ? 'Signed in' : AM == 'up' ? 'Account created' : 'Password changed');
    if (rec) recoveryDialog(rec);
    if (CUR != 'game') show(CUR);
  } catch (e) { if (!modalOpen('au')) return toast(e.message); err(e.message); btn.disabled = false; btn.textContent = label; }
}
/* Shown once after sign-up or a reset: the only way back in if the password is forgotten. */
function recoveryDialog(code) {
  // No cross here on purpose: this code is shown once, so it closes only when the player says it is saved.
  modal('rcd', 'Save your recovery code', `<p>If you forget your password, this code is the only way to get back into your account. We cannot email it to you. Write it down or store it in a password manager.</p><div class="rcode">${esc(code)}</div><div class="row" style="margin-top:1rem"><button class="g3d" onclick="try{navigator.clipboard.writeText('${esc(code)}');toast('Copied')}catch{}">Copy</button><button class="g3d p" onclick="closeModal('rcd')">I have saved it</button></div>`, { locked: 1 });
}
