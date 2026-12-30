/* Sign-in, joining by invitation, and choosing a workspace. Opens the app
 * through core/cloud-app.js once it knows who is signed in. */
(function () {
  'use strict';
  const URL = 'https://rureibybwgqyzulvicnl.supabase.co', KEY = 'sb_publishable_8Hvr3IydxMhLrBJNt8h7CA_EQPvHGgk';
  const B = 'krakon_active_business_id', U = 'krakon_active_user_id';
  const LAST = 'krakon_last_workspace', INVITE = 'krakon_join_token';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
  let client, waitTimer, joining = false;

  // The token is after the #, so it is never sent to a web server or logged.
  const fromLink = /[#&]join=([0-9a-f]{64})\b/.exec(location.hash);
  if (fromLink) { localStorage.setItem(INVITE, fromLink[1]); history.replaceState(null, '', location.pathname + location.search); }

  const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch (e) { return null; } };
  const forgetWorkspace = () => { sessionStorage.removeItem(B); sessionStorage.removeItem(U); localStorage.removeItem(LAST); };
  function openWorkspace(business, user) {
    sessionStorage.setItem(B, business); sessionStorage.setItem(U, user.id);
    localStorage.setItem(LAST, JSON.stringify({ business, user: user.id, email: user.email }));
    location.reload();
  }

  function mount() {
    if ($('krakonAuthGate')) return;
    const e = document.createElement('div');
    e.id = 'krakonAuthGate';
    e.innerHTML = '<div class="ka-wrap"><div class="ka-brand"><div class="ka-mark">K</div><div><strong>KRAKON</strong><small>EVENT OPERATIONS PLATFORM</small></div></div>' +
      '<section class="ka-card"><div class="ka-kicker">SECURE WORKSPACE ACCESS</div><h1 id="kaTitle">Welcome back.</h1><p id="kaIntro"></p><div id="kaMessage" class="ka-message" role="status"></div>' +
      '<form id="kaLogin"><label id="kaNameRow" hidden>Your name<input id="kaName" autocomplete="name" maxlength="120" placeholder="First and last name"></label>' +
      '<label>Email address<input id="kaEmail" type="email" autocomplete="username" required></label>' +
      '<label>Password<input id="kaPassword" type="password" autocomplete="current-password" required></label>' +
      '<button id="kaSubmit">Sign in to KRAKON</button></form>' +
      '<button id="kaToggle" type="button" class="ka-secondary" hidden></button>' +
      '<div id="kaBusinesses" hidden></div><button id="kaSignOut" type="button" class="ka-secondary" hidden>Sign out</button><p class="ka-foot">Secure access to your KRAKON workspace.</p></section></div>';
    document.body.appendChild(e);
  }
  function msg(text, isError) { $('kaMessage').textContent = text || ''; $('kaMessage').className = 'ka-message' + (isError ? ' error' : ''); }
  function view(title, intro, { login = false, list = false, signOut = false } = {}) {
    $('krakonAuthGate').style.display = 'grid';
    $('kaTitle').textContent = title; $('kaIntro').textContent = intro;
    $('kaLogin').hidden = !login; $('kaBusinesses').hidden = !list; $('kaSignOut').hidden = !signOut;
    $('kaToggle').hidden = !(login && localStorage.getItem(INVITE));
  }
  function loginView() {
    setSignup(false);
    view('Welcome back.', 'Sign in to access your business operations.', { login: true });
  }
  function setSignup(on) {
    joining = on;
    $('kaNameRow').hidden = !on; $('kaName').required = on;
    $('kaPassword').autocomplete = on ? 'new-password' : 'current-password';
    $('kaPassword').minLength = on ? 8 : 0;
    $('kaSubmit').textContent = on ? 'Join' : 'Sign in to KRAKON';
    $('kaToggle').textContent = on ? 'I already have an account' : 'I need to create an account';
  }

  // --- joining by invitation ---
  async function joinView(token) {
    msg('Checking your invitation…');
    const { data, error } = await client.rpc('krakon_preview_invite', { p_token: token });
    if (error) { loginView(); msg('Could not check your invitation. Check your signal, then reload this page.', true); return; }
    if (!data) { localStorage.removeItem(INVITE); loginView(); msg('This invitation link has expired or was already used. Ask for a new one.', true); return; }
    setSignup(true);
    if (data.name) $('kaName').value = data.name;
    view('Join ' + data.business, 'Create your login to join as ' + data.role + '.' + (data.personal ? '' : ' A manager will approve you, then you are in.'), { login: true });
    msg('');
  }
  async function signUp(token) {
    const { data, error } = await client.auth.signUp({
      email: $('kaEmail').value.trim(), password: $('kaPassword').value,
      // Kept with the account in case the confirmation email is opened on another device.
      options: { data: { display_name: $('kaName').value.trim(), krakon_join: token }, emailRedirectTo: appUrl() },
    });
    if (error) throw error;
    if (data.session) return data.session;
    if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) {
      setSignup(false); throw new Error('That email already has an account. Enter its password to sign in.');
    }
    setSignup(false);
    view('Check your email', 'Tap the link we sent to ' + $('kaEmail').value.trim() + ' to confirm it is you, then sign in here. Check your junk folder if you cannot see it.', { login: true });
    msg('');
    return null;
  }
  // Returns true if the screen was dealt with.
  async function acceptInvite(session, token) {
    const meta = session.user.user_metadata || {};
    const { data, error } = await client.rpc('krakon_accept_invite', { p_token: token, p_name: meta.display_name || null });
    if (error && !error.code) throw new Error('Could not use your invitation. Check your signal, then reload this page.');
    localStorage.removeItem(INVITE);
    if (meta.krakon_join) await client.auth.updateUser({ data: { krakon_join: null } }).catch(() => {});
    if (error) { await chooseWorkspace(session, true); msg(error.message, true); return true; }
    if (data.status === 'active') openWorkspace(data.business_id, session.user);
    else waitingView(session, data.business_id, data.business);
    return true;
  }
  function waitingView(session, businessId, business) {
    view('Waiting for approval', (business ? 'You have asked to join ' + business + '. ' : '') + 'A manager needs to approve you. Leave this open: it lets you in by itself.', { signOut: true });
    msg('Signed in as ' + session.user.email);
    clearTimeout(waitTimer);
    waitTimer = setTimeout(async () => {
      const { data, error } = await client.from('krakon_business_memberships').select('status').eq('user_id', session.user.id).eq('business_id', businessId).maybeSingle();
      if (!error && data && data.status === 'active') return openWorkspace(businessId, session.user);
      if (!error && !data) { await chooseWorkspace(session, true); msg('Your request to join was not approved.', true); return; }
      waitingView(session, businessId, business);
    }, 8000);
  }

  // --- choosing a workspace ---
  async function chooseWorkspace(session, ignoreInvite) {
    const token = !ignoreInvite && localStorage.getItem(INVITE);
    if (token) return acceptInvite(session, token);
    msg('Checking your business access…');
    const { data, error } = await client.from('krakon_business_memberships').select('business_id,status,krakon_businesses(id,name,registration_country,default_currency,timezone)').eq('user_id', session.user.id);
    if (error) throw error;
    const businesses = data.filter(x => x.status === 'active').map(x => x.krakon_businesses).filter(Boolean), waiting = data.find(x => x.status === 'invited');
    msg('Signed in as ' + session.user.email);
    if (!businesses.length) {
      const saved = (session.user.user_metadata || {}).krakon_join;
      if (saved && !ignoreInvite) return acceptInvite(session, saved);
      if (waiting) return waitingView(session, waiting.business_id);
      view('No workspace access yet', 'This account is not part of a business.', { list: true, signOut: true });
      $('kaBusinesses').innerHTML = '<p class="ka-help">Ask for an invitation link or QR code, or register your own business.</p><a class="ka-link" href="./setup/">Register a business</a>';
      return;
    }
    view('Choose your workspace', 'Select the business you want to work in.', { list: true, signOut: true });
    $('kaBusinesses').innerHTML = businesses.map(b => '<button type="button" class="ka-business" data-id="' + esc(b.id) + '"><strong>' + esc(b.name || 'Business') + '</strong><small>' + esc(b.registration_country || '') + ' · ' + esc(b.default_currency || '') + ' · ' + esc(b.timezone || '') + '</small></button>').join('');
    $('kaBusinesses').querySelectorAll('[data-id]').forEach(btn => btn.addEventListener('click', () => openWorkspace(btn.dataset.id, session.user)));
  }

  async function start() {
    mount(); loginView();
    if (!window.supabase?.createClient) { msg('Secure sign-in could not load. Refresh and try again.', true); return; }
    client = window.krakonAuthClient = window.supabase.createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    $('kaToggle').addEventListener('click', () => { setSignup(!joining); msg(''); });
    $('kaLogin').addEventListener('submit', async e => {
      e.preventDefault(); $('kaSubmit').disabled = true;
      msg(joining ? 'Setting up your account…' : 'Signing in…');
      try {
        let session;
        if (joining) session = await signUp(localStorage.getItem(INVITE));
        else {
          const { data, error } = await client.auth.signInWithPassword({ email: $('kaEmail').value.trim(), password: $('kaPassword').value });
          if (error) throw error;
          session = data.session;
        }
        if (session) { forgetWorkspace(); await chooseWorkspace(session); }
      } catch (err) { msg(err.message || 'Sign-in failed.', true); } finally { $('kaSubmit').disabled = false; }
    });
    $('kaSignOut').addEventListener('click', async () => { clearTimeout(waitTimer); await client.auth.signOut({ scope: 'local' }); forgetWorkspace(); loginView(); msg('You have been signed out.'); });
    client.auth.onAuthStateChange(event => {
      if (event !== 'SIGNED_OUT') return;
      clearTimeout(waitTimer); forgetWorkspace();
      if (window.KrakonIdentity) { location.reload(); return; }
      loginView();
    });
    try {
      const last = readLast();
      let session = null;
      // With no signal, reopen what this person had open. Checking the sign-in
      // would only wait and fail; it is checked as soon as signal returns.
      if (navigator.onLine === false && last) session = { user: { id: last.user, email: last.email } };
      else {
        const { data, error } = await client.auth.getSession();
        session = data.session;
        if (!session && error && last && error.name === 'AuthRetryableFetchError') session = { user: { id: last.user, email: last.email } };
        else if (error) throw error;
      }
      const token = localStorage.getItem(INVITE);
      if (!session) { forgetWorkspace(); if (token) await joinView(token); return; }
      if (token && navigator.onLine !== false) { await acceptInvite(session, token); return; }
      if (sessionStorage.getItem(U) !== session.user.id) sessionStorage.removeItem(B);
      const id = sessionStorage.getItem(B);
      if (!id) {
        if (last && last.user === session.user.id) openWorkspace(last.business, session.user);
        else await chooseWorkspace(session);
        return;
      }
      view('Opening your workspace', 'Loading your latest records.', { signOut: true }); msg('');
      const opened = await window.KrakonApp.start({ client, session, businessId: id });
      if (!opened) { forgetWorkspace(); await chooseWorkspace(session); return; }
      $('krakonAuthGate').style.display = 'none'; document.body.dataset.krakonBusinessId = id; document.body.dataset.krakonUserId = session.user.id;
    } catch (err) { loginView(); msg(err.message || 'Unable to verify workspace access.', true); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
