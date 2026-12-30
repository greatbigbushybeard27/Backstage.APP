/* Connects the app to KRAKON: who is signed in, what they may do, and saving.
 * Started by js/legacy/42-krakon-auth-gate.js after sign-in. */
(function () {
  'use strict';
  const POLL_MS = 30000, SAVE_DELAY_MS = 800;

  // --- device storage (IndexedDB: photos are too big for localStorage) ---
  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('krakon-cloud', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('state');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  let db;
  async function idb(mode, action) {
    db = db || openDb();
    const connection = await db;
    return new Promise((resolve, reject) => {
      const tx = connection.transaction('state', mode), request = action(tx.objectStore('state'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Device storage failed'));
    });
  }
  const idbGet = key => idb('readonly', s => s.get(key));
  const idbSet = (key, value) => idb('readwrite', s => s.put(value, key));

  // --- identity ---
  // The app's permission names -> the database permissions that satisfy them.
  const own = { 'crew.availability.manageOwn': ['crew.availability.manage_own'], 'crew.hours.viewOwn': ['crew.hours.view_own'] };
  const PERMISSIONS = Object.assign({
    'jobs.view': ['jobs.view', 'jobs.manage'], 'jobs.create': ['jobs.manage'], 'jobs.edit': ['jobs.edit', 'jobs.manage'],
    'jobs.delete': ['jobs.manage'], 'jobs.progress': ['jobs.edit', 'jobs.manage'], 'jobs.assignCrew': ['jobs.edit', 'jobs.manage'],
    'equipment.view': ['equipment.view', 'equipment.manage'], 'equipment.create': ['equipment.manage'],
    'equipment.edit': ['equipment.edit', 'equipment.manage'], 'equipment.delete': ['equipment.manage'],
    'equipment.stock': ['equipment.stock', 'equipment.manage'], 'equipment.scan': ['equipment.view', 'equipment.manage'],
    'vehicles.view': ['vehicles.view', 'vehicles.manage'], 'vehicles.check': ['vehicles.view', 'vehicles.manage'],
    'vehicles.edit': ['vehicles.manage'], 'vehicles.delete': ['vehicles.manage'], 'vehicles.maintenance': ['vehicles.manage'],
    'crew.view': ['crew.view'], 'crew.manage': ['crew.manage'], 'crew.schedule': ['crew.schedule'],
    'crew.hours.viewAll': ['crew.hours.view_all', 'crew.hours.approve'], 'crew.hours.approve': ['crew.hours.approve'],
    'crew.pay.view': ['crew.pay.view', 'crew.pay.manage'], 'crew.pay.manage': ['crew.pay.manage'],
    'customers.view': ['customers.view', 'customers.manage'], 'customers.manage': ['customers.manage'],
    'portaloo.view': ['jobs.view', 'jobs.manage'], 'portaloo.service': ['jobs.edit', 'jobs.manage'], 'portaloo.manage': ['jobs.manage'],
    'documents.view': ['jobs.view', 'jobs.manage'], 'reports.view': ['finance.view_margin'], 'members.manage': ['members.manage'],
    'finance.view': ['finance.view_margin'], 'finance.manage': ['payments.manage'],
  }, own);
  const EVERYONE = new Set(['dashboard.view', 'weather.view', 'notifications.view', 'finance.claims.viewOwn', 'finance.claims.submit']);

  function createIdentity(info) {
    const permissions = new Set(info.permissions), isOwner = info.roleKey === 'owner';
    // Used when the account is not linked to a crew record.
    const account = { id: 'account:' + info.userId, name: info.email, role: isOwner ? 'administrator' : 'crew', systemAdmin: isOwner };
    function can(key) {
      if (key === 'users.switch') return false; // role previews are for development only
      if (isOwner || EVERYONE.has(key)) return true;
      // Anything not listed, such as settings, needs business management.
      return (PERMISSIONS[key] || ['business.manage']).some(p => permissions.has(p));
    }
    return {
      can,
      currentUser: () => (info.crewId && (data.users || []).find(u => u.id === info.crewId)) || account,
      isDirector: () => isOwner || permissions.has('business.manage'),
      renderAccount,
    };
    function renderAccount(host) {
      host.innerHTML = '<div class="card" style="margin-top:16px"><h3>Your account</h3><p data-who></p><p data-sync class="small muted"></p>' +
        '<button type="button" data-act="team">Invite &amp; share</button> ' +
        '<button type="button" class="secondary" data-act="sync">Save and refresh now</button> ' +
        '<button type="button" class="secondary" data-act="switch">Switch business</button> ' +
        '<button type="button" class="secondary" data-act="out">Sign out</button>' +
        (can('settings.manage') ? '<p class="small muted" style="margin-top:12px">Roles and permissions are managed in <a href="./setup/">business setup</a>.</p>' : '') + '</div>';
      host.querySelector('[data-who]').textContent = info.email + ' · ' + info.roleName;
      host.querySelector('[data-sync]').textContent = describe();
      host.onclick = e => {
        const act = e.target.dataset && e.target.dataset.act;
        if (act === 'team') window.KrakonTeam.open();
        if (act === 'sync') sync.sync(true);
        if (act === 'switch') leave(() => { sessionStorage.removeItem('krakon_active_business_id'); localStorage.removeItem('krakon_last_workspace'); });
        if (act === 'out') leave(() => client.auth.signOut({ scope: 'local' }));
      };
    }
  }
  async function leave(action) {
    await sync.sync(false);
    if (last.unsaved && !confirm(last.unsaved + ' change(s) have not been saved to KRAKON yet. They stay on this device until you sign in here again. Continue?')) return;
    await action();
    location.reload();
  }

  async function loadIdentity(session, businessId) {
    const member = await client.from('krakon_business_memberships')
      .select('role_id,krakon_business_roles(role_key,name)').eq('user_id', session.user.id).eq('business_id', businessId).eq('status', 'active').maybeSingle();
    if (member.error) throw member.error;
    if (!member.data) return null;
    const [grants, crew] = await Promise.all([
      client.from('krakon_role_permissions').select('permission_key').eq('role_id', member.data.role_id).eq('granted', true),
      client.from('krakon_crew_members').select('id').eq('business_id', businessId).eq('user_id', session.user.id).is('deleted_at', null).maybeSingle(),
    ]);
    if (grants.error) throw grants.error;
    if (crew.error) throw crew.error;
    return {
      userId: session.user.id, email: session.user.email, roleKey: member.data.krakon_business_roles.role_key,
      roleName: member.data.krakon_business_roles.name, permissions: grants.data.map(g => g.permission_key), crewId: crew.data && crew.data.id,
    };
  }

  // --- status ---
  let client, sync, last = { state: 'saved', unsaved: 0, issues: [] };
  function describe() {
    const n = last.unsaved, changes = n + (n === 1 ? ' change' : ' changes');
    if (last.state === 'saved') return 'All changes saved';
    if (last.state === 'saving') return 'Saving…';
    if (last.state === 'refused') return last.issues.length + ' not saved: ' + last.issues[0].reason;
    if (last.state === 'offline') return (n ? changes + ' waiting to save. ' : '') + (navigator.onLine === false ? 'You are offline.' : last.message || 'No connection to KRAKON.');
    return 'Saving problem: ' + (last.message || 'unknown error');
  }
  function showStatus(next) {
    last = next;
    let pill = document.getElementById('krakonSyncStatus');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'krakonSyncStatus';
      pill.setAttribute('role', 'status');
      pill.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(76px + env(safe-area-inset-bottom));z-index:950;max-width:90vw;padding:8px 14px;border-radius:18px;background:#3b2412;color:#fff;border:1px solid #b87345;font-size:13px;pointer-events:none';
      document.body.appendChild(pill);
    }
    pill.hidden = last.state === 'saved' || last.state === 'saving';
    pill.textContent = pill.hidden ? '' : describe();
    const line = document.querySelector('#backstageAccessSettings [data-sync]');
    if (line) line.textContent = describe();
  }

  // --- keeping the screen up to date ---
  function busy() {
    const modal = document.getElementById('modal'), field = document.activeElement;
    return (modal && !modal.classList.contains('hidden')) || (field && /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName) && !field.closest('#krakonAuthGate'));
  }
  let renderDue = false;
  function refreshScreen() {
    try { persistMainData(); } catch (e) { console.warn('Could not update the device copy', e); }
    if (busy()) { renderDue = true; return; }
    renderDue = false;
    try { window.render(); window.refreshAccess(); } catch (e) { console.error('Could not refresh the screen', e); }
  }

  // Earlier versions filled every new workspace with demo records.
  const isDemo = r => !!r && r.demo === true;
  const demoLists = () => Object.keys(data).filter(k => Array.isArray(data[k]) && data[k].some(isDemo));
  const hasDemoRecords = () => demoLists().length > 0;
  const removeDemoRecords = () => demoLists().forEach(k => { data[k] = data[k].filter(r => !isDemo(r)); });

  // Raise this when more kinds of record move to KRAKON. A device linked under
  // an older number backs up its copy before starting from the server's.
  const LINK_VERSION = 2;
  let timer;
  const saveSoon = () => { clearTimeout(timer); timer = setTimeout(() => sync.sync(false), SAVE_DELAY_MS); return true; };
  const quietly = promise => promise.catch(e => console.warn('KRAKON device storage', e));

  /* Returns false if the person has no active membership of this business. */
  async function start({ client: supabaseClient, session, businessId }) {
    client = supabaseClient;
    const key = businessId + ':' + session.user.id;
    let info;
    try {
      if (navigator.onLine === false) throw new Error('No network connection.');
      info = await loadIdentity(session, businessId);
      if (!info) return false;
      await idbSet('identity:' + key, info);
    } catch (e) {
      // With no signal, carry on with what this person last had on this device.
      info = navigator.onLine === false || /fetch|network|load failed/i.test(e.message || '') ? await idbGet('identity:' + key) : null;
      if (!info || !(await idbGet('sync:' + key))) throw e;
    }
    window.KrakonIdentity = createIdentity(info);
    sync = window.KrakonCloudSync.createSync({
      client, businessId, crewId: info.crewId, records: window.KrakonCloudRecords,
      permissions: new Set(info.permissions), getData: () => data,
      store: { get: () => idbGet('sync:' + key), set: value => idbSet('sync:' + key, value) },
      onChange: refreshScreen, onStatus: showStatus, isOnline: () => navigator.onLine !== false,
    });
    const linked = await idbGet('linked:' + businessId) === LINK_VERSION;
    const backup = copy => idbSet('backup:' + key + ':' + new Date().toISOString(), copy);
    if (!linked && hasDemoRecords()) { await backup(JSON.parse(JSON.stringify(data))); removeDemoRecords(); }
    await sync.start({
      linked, backup,
      confirmUpload: async count => confirm('This workspace is empty, but this device has ' + count + ' record(s) for it.\n\nOK: upload them to KRAKON.\nCancel: start empty (a backup copy stays on this device).'),
    });
    await idbSet('linked:' + businessId, LINK_VERSION);

    // Every save in the app ends up here.
    window.scheduleCloudPush = saveSoon;
    // Several rota screens call persist(), which was never defined, so their
    // changes were not saved.
    if (typeof window.persist !== 'function') window.persist = () => window.save();
    window.cloudIsReady = () => true;
    window.cloudStatusText = describe;

    window.KrakonTeam.start({ client, businessId, userId: info.userId, crewId: info.crewId });

    // Also catches changes made without calling save().
    setInterval(() => { if (renderDue) refreshScreen(); if (!document.hidden && !busy()) sync.sync(true); }, POLL_MS);
    window.addEventListener('online', () => sync.sync(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { quietly(sync.remember()); sync.sync(false); } else sync.sync(!busy()); });
    window.addEventListener('pagehide', () => quietly(sync.remember()));
    return true;
  }

  window.KrakonApp = { start, sync: pull => sync.sync(pull) };
})();
