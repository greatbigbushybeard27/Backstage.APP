/* Sharing the app, inviting people, approving them, and answering shift offers.
 * The database (supabase/migrations/20261230144936) enforces who may do what. */
(function () {
  'use strict';
  const el = id => document.getElementById(id);
  const text = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const day = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  let client, businessId, userId, crewId;

  function check({ data, error }) {
    if (error) throw new Error(error.code ? error.message : 'No connection to KRAKON. Try again when you have signal.');
    return data;
  }
  async function attempt(button, action) {
    if (button) button.disabled = true;
    try { return await action(); } catch (e) { alert(e.message); return undefined; } finally { if (button) button.disabled = false; }
  }

  // --- link and QR code ---
  function showLink(host, url, title, note) {
    const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make();
    host.innerHTML = '<div style="background:#fff;padding:14px;border-radius:12px;width:220px;margin:14px auto">' + qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) + '</div>' +
      '<p class="small muted" style="text-align:center">' + text(note) + '</p><div class="actions"><button type="button" data-share>Send link</button><button type="button" class="secondary" data-copy>Copy link</button></div>';
    host.dataset.url = url;
    const copy = async button => {
      try { await navigator.clipboard.writeText(url); button.textContent = 'Copied'; } catch (e) { prompt('Copy this link:', url); }
    };
    host.querySelector('[data-copy]').onclick = e => copy(e.target);
    const share = host.querySelector('[data-share]');
    if (navigator.share) share.onclick = () => navigator.share({ title: 'KRAKON', text: title, url }).catch(() => {});
    else share.remove();
    host.scrollIntoView({ block: 'nearest' });
  }

  async function load() {
    const table = (name, columns) => client.from(name).select(columns).eq('business_id', businessId);
    const [members, roles, crew, links] = await Promise.all([
      table('krakon_business_memberships', 'id,user_id,member_email,display_name,role_id,status').order('created_at'),
      table('krakon_business_roles', 'id,role_key,name').order('created_at'),
      table('krakon_crew_members', 'id,name,user_id').is('deleted_at', null).order('name'),
      table('krakon_invite_links', 'id,role_id,crew_id,expires_at').is('revoked_at', null).is('used_at', null).gt('expires_at', new Date().toISOString()).order('created_at'),
    ]);
    return { members: check(members), roles: check(roles), crew: check(crew), links: check(links) };
  }

  async function open() {
    const manager = window.can('members.manage');
    openModal('<h2>Invite &amp; share</h2><div id="krakonTeam">' +
      (manager ? '<p class="muted">Loading your team…</p>' : '') + '</div>' +
      '<h3>Share the app</h3><p class="small muted">Opens KRAKON for people who already have a login.' + (manager ? ' To add someone new, use Invite above.' : ' New people need an invitation from a manager.') + '</p><div id="krakonShareApp"></div>' +
      '<details style="margin-top:12px"><summary>Put the app on a home screen</summary><p class="small"><b>iPhone:</b> open the link in Safari, tap Share, then Add to Home Screen.<br><b>Android:</b> open the link in Chrome, tap the ⋮ menu, then Install app or Add to Home screen.</p></details>');
    showLink(el('krakonShareApp'), appUrl(), 'Open KRAKON', appUrl());
    if (manager) await render();
  }

  async function render() {
    const host = el('krakonTeam');
    if (!host) return;
    let t;
    try { t = await load(); } catch (e) { host.innerHTML = '<p class="muted"></p>'; host.firstChild.textContent = e.message; return; }
    const staffRoles = t.roles.filter(r => r.role_key !== 'owner'), role = id => (t.roles.find(r => r.id === id) || {}).name || 'Unknown role';
    const usual = (staffRoles.find(r => r.role_key === 'crew') || staffRoles[0] || {}).id;
    const roleOptions = chosen => staffRoles.map(r => '<option value="' + r.id + '"' + (r.id === chosen ? ' selected' : '') + '>' + text(r.name) + '</option>').join('');
    const free = t.crew.filter(c => !c.user_id), crewOptions = free.map(c => '<option value="' + text(c.id) + '">' + text(c.name || 'Unnamed') + '</option>').join('');
    const crewOf = m => t.crew.find(c => c.user_id === m.user_id), nameOf = m => (crewOf(m) || {}).name || m.display_name || m.member_email || (m.user_id === userId ? 'You' : 'Team member');
    const card = inner => '<div class="card" style="margin:8px 0">' + inner + '</div>';
    const waiting = t.members.filter(m => m.status === 'invited'), people = t.members.filter(m => m.status !== 'invited');

    host.innerHTML =
      (waiting.length ? '<h3>Waiting for approval</h3>' + waiting.map(m => {
        const match = free.find(c => (c.name || '').trim().toLowerCase() === (m.display_name || '').trim().toLowerCase());
        return card('<b>' + text(m.display_name || 'New person') + '</b><div class="small muted">' + text(m.member_email) + '</div>' +
          '<label>Role<select data-role>' + roleOptions(m.role_id) + '</select></label>' +
          '<label>Crew profile<select data-crew><option value="">Create a new one</option>' + crewOptions + '</select></label>' +
          '<div class="actions"><button type="button" data-approve="' + m.id + '"' + (match ? ' data-match="' + text(match.id) + '"' : '') + '>Approve</button><button type="button" class="secondary" data-decline="' + m.id + '">Decline</button></div>');
      }).join('') : '') +
      '<h3>Invite</h3>' + card('<label>Who is it for?<select id="ktWho"><option value="">Anyone in the team: I approve each person</option>' +
        (free.length ? '<optgroup label="One person: works once, no approval needed">' + crewOptions + '</optgroup>' : '') + '</select></label>' +
        '<label>Role<select id="ktRole">' + roleOptions(usual) + '</select></label><button type="button" data-create>Create link and QR code</button><div id="ktLink"></div>') +
      '<h3>People with access</h3>' + people.map(m => {
        const owner = (t.roles.find(r => r.id === m.role_id) || {}).role_key === 'owner', active = m.status === 'active';
        return card('<b>' + text(nameOf(m)) + '</b><div class="small muted">' + text([m.member_email, active ? '' : 'Access removed'].filter(Boolean).join(' · ')) + '</div>' +
          (owner ? '<div class="small">Owner</div>' : '<label>Role<select data-change="' + m.id + '">' + roleOptions(m.role_id) + '</select></label>') +
          (active && !crewOf(m) ? '<label>Crew profile<select data-link="' + m.user_id + '"><option value="">Not linked</option>' + crewOptions + '</select></label>' : '') +
          (owner || m.user_id === userId ? '' : '<button type="button" class="secondary" data-access="' + m.id + '" data-to="' + (active ? 'suspended' : 'active') + '">' + (active ? 'Remove access' : 'Restore access') + '</button>'));
      }).join('') +
      (t.links.length ? '<h3>Links in use</h3>' + t.links.map(l => card('<b>' + text(l.crew_id ? (t.crew.find(c => c.id === l.crew_id) || {}).name : 'Team link') + '</b><div class="small muted">' +
        text(role(l.role_id) + ' · works until ' + day(l.expires_at)) + '</div><button type="button" class="secondary" data-revoke="' + l.id + '">Turn off</button>')).join('') : '');
    host.querySelectorAll('[data-match]').forEach(b => { b.closest('.card').querySelector('[data-crew]').value = b.dataset.match; });

    const done = async () => { await window.KrakonApp.sync(true); await render(); checkWaiting(); };
    const memberships = () => client.from('krakon_business_memberships');
    // A refused update reports success with no rows.
    const changed = rows => { if (!check(rows).length) throw new Error('You do not have permission to do that.'); };
    host.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset, box = b.closest('.card');
      if ('create' in d) attempt(b, async () => {
        const who = el('ktWho').value, name = who && el('ktWho').selectedOptions[0].textContent;
        const link = check(await client.rpc('krakon_create_invite', { p_business_id: businessId, p_role_id: el('ktRole').value, p_crew_id: who || null }));
        showLink(el('ktLink'), appUrl() + '#join=' + link.token, 'Join us on KRAKON',
          (who ? 'For ' + name + ' only. Works once' : 'Anyone with this can ask to join, and you approve them. Works') + ' until ' + day(link.expires_at) + '.');
      });
      if (d.approve) attempt(b, async () => {
        check(await client.rpc('krakon_review_member', { p_membership_id: d.approve, p_approve: true, p_role_id: box.querySelector('[data-role]').value, p_crew_id: box.querySelector('[data-crew]').value || null }));
        await done();
      });
      if (d.decline && confirm('Decline this request?')) attempt(b, async () => { check(await client.rpc('krakon_review_member', { p_membership_id: d.decline, p_approve: false })); await done(); });
      if (d.access && (d.to === 'active' || confirm('Remove this person\'s access? Their records are kept.'))) attempt(b, async () => { changed(await memberships().update({ status: d.to }).eq('id', d.access).select('id')); await done(); });
      if (d.revoke) attempt(b, async () => { check(await client.from('krakon_invite_links').update({ revoked_at: new Date().toISOString() }).eq('id', d.revoke)); await render(); });
    };
    host.onchange = e => {
      const s = e.target, d = s.dataset;
      if (d.change) attempt(s, async () => { try { changed(await memberships().update({ role_id: s.value }).eq('id', d.change).select('id')); } finally { await render(); } });
      if (d.link && s.value) attempt(s, async () => { try { changed(await client.from('krakon_crew_members').update({ user_id: d.link }).eq('business_id', businessId).eq('id', s.value).select('id')); } finally { await done(); } });
    };
  }

  // --- banner when someone is waiting ---
  let dismissed = 0;
  async function checkWaiting() {
    if (!window.can('members.manage') || document.hidden) return;
    const { count, error } = await client.from('krakon_business_memberships').select('id', { count: 'exact', head: true }).eq('business_id', businessId).eq('status', 'invited');
    if (error) return;
    let bar = el('krakonWaiting');
    if (!count || count <= dismissed) { if (bar) bar.remove(); if (!count) dismissed = 0; return; }
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'krakonWaiting'; bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(136px + env(safe-area-inset-bottom));z-index:940;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:14px;background:#3b2412;color:#fff;border:1px solid #b87345';
      document.body.appendChild(bar);
    }
    bar.innerHTML = '<b style="flex:1">' + count + (count === 1 ? ' person is' : ' people are') + ' waiting to join</b><button type="button" data-review>Review</button><button type="button" class="secondary" aria-label="Dismiss">×</button>';
    bar.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      dismissed = count; bar.remove();
      if ('review' in b.dataset) open();
    };
  }

  // --- shift offers ---
  async function respond(id, accept) {
    if (!crewId) return alert('Your login is not linked to a crew profile yet. Ask a manager to link it.');
    if (accept) {
      const me = window.currentUser(), request = (data.staffRequests || []).find(r => String(r.id) === String(id)), rules = window.BackstageCrewScheduleV159;
      if (request && rules && !rules.canAccept(me, request)) return alert('This shift overlaps an existing booking, an unavailable day, or a day you have not marked available. Check your crew calendar first.');
    } else if (!confirm('Withdraw from this shift?')) return;
    await window.KrakonApp.sync(false); // a shift or day marked just now must be known first
    const ok = await attempt(null, async () => { check(await client.rpc('krakon_respond_shift', { p_business_id: businessId, p_request_id: id, p_accept: accept })); return true; });
    await window.KrakonApp.sync(true);
    for (const name of ['renderCrewAvailableShifts', 'renderStaffCalendar']) try { window[name](); } catch (e) { console.warn(name, e); }
    if (ok) alert(accept ? 'Shift accepted. It is now confirmed in your Crew Calendar.' : 'You have withdrawn from this shift.');
  }

  window.KrakonTeam = {
    open, checkWaiting,
    start(info) {
      ({ client, businessId, userId, crewId } = info);
      window.acceptCrewRequestV745 = id => respond(id, true);
      window.withdrawCrewRequestV745 = id => respond(id, false);
      const menu = document.querySelector('.menu-drawer-link[data-page="settings"]');
      if (menu && !el('krakonInviteMenu')) {
        menu.insertAdjacentHTML('beforebegin', '<button id="krakonInviteMenu" type="button" class="menu-drawer-link"><span class="menu-icon">📲</span>Invite &amp; share</button>');
        el('krakonInviteMenu').onclick = () => { closeBackstageMenu(); open(); };
      }
      checkWaiting(); setInterval(checkWaiting, 60000);
    },
  };
})();
