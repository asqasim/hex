/* Email account dialogs: sign in, create account, reset password with the recovery code,
   and the one-time recovery code screen. The password is stretched in the browser (see kdf). */
let AM = 'in';   // 'in' | 'up' | 'reset'
function authDialog(mode) {
  AM = mode || 'in';
  let m = $('#au'); if (!m) { m = document.createElement('div'); m.id = 'au'; m.className = 'ovl'; m.onclick = e => e.target == m && m.classList.remove('on'); document.body.append(m); }
  const up = AM == 'up', rs = AM == 'reset', name = /^Guest\d+$/.test(S.name) ? '' : S.name;
  m.innerHTML = `<div class="card" style="width:min(420px,100%)"><h2>${rs ? 'Reset password' : up ? 'Create account' : 'Sign in'}</h2>${rs ? '' : `<div class="seg"><button class="${up ? '' : 'p'}" onclick="authDialog('in')">Sign in</button><button class="${up ? 'p' : ''}" onclick="authDialog('up')">Create account</button></div>`}<label>Email</label><input id="ae" type="email" autocomplete="email" onkeydown="if(event.key=='Enter')authGo()">${rs ? '<label>Recovery code</label><input id="ac" placeholder="XXXX-XXXX-XXXX-XXXX" autocapitalize="characters">' : ''}${up ? `<label>Display name</label><input id="an" maxlength="20" value="${esc(name)}" placeholder="Shown to other players">` : ''}<label>${rs ? 'New password' : 'Password'}</label><input id="ap" type="password" autocomplete="${up || rs ? 'new-password' : 'current-password'}" placeholder="${AM == 'in' ? '' : 'At least 8 characters'}" onkeydown="if(event.key=='Enter')authGo()"><p class="err" id="aerr"></p><div class="row"><button class="p" id="ago" onclick="authGo()">${rs ? 'Reset password' : up ? 'Create account' : 'Sign in'}</button><button onclick="$('#au').classList.remove('on')">Cancel</button></div>${AM == 'in' ? '<p style="margin-top:1rem"><a href="#" onclick="authDialog(\'reset\');return false">Forgot your password?</a></p>' : ''}</div>`;
  m.classList.add('on'); $('#ae').focus();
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
    $('#au').classList.remove('on'); toast(AM == 'in' ? 'Signed in' : AM == 'up' ? 'Account created' : 'Password changed');
    if (rec) recoveryDialog(rec);
    if (CUR != 'game') show(CUR);
  } catch (e) { err(e.message); btn.disabled = false; btn.textContent = label; }
}
/* Shown once after sign-up or a reset: the only way back in if the password is forgotten. */
function recoveryDialog(code) {
  let m = $('#rcd'); if (!m) { m = document.createElement('div'); m.id = 'rcd'; m.className = 'ovl'; document.body.append(m); }
  m.innerHTML = `<div class="card" style="width:min(420px,100%)"><h2>Save your recovery code</h2><p>If you forget your password, this code is the only way to get back into your account. We cannot email it to you. Write it down or store it in a password manager.</p><div class="rcode">${esc(code)}</div><div class="row" style="margin-top:1rem"><button onclick="try{navigator.clipboard.writeText('${esc(code)}');toast('Copied')}catch{}">Copy</button><button class="p" onclick="$('#rcd').classList.remove('on')">I have saved it</button></div></div>`;
  m.classList.add('on');
}
