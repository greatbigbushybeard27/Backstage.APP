// Syncs simulated devices through the real API and database rules.
// See supabase/tests/run.sh for how to run it.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execSync } = require('node:child_process');
const { createClient } = require('@supabase/supabase-js');
const records = require('../core/cloud-records.js');
const { createSync } = require('../core/cloud-sync.js');

const API = `http://127.0.0.1:${process.env.API_PORT}`;
const sql = q => execSync(process.env.TEST_PSQL, { input: q }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const body = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  return body + '.' + crypto.createHmac('sha256', process.env.API_JWT_SECRET).update(body).digest('base64url');
}
const [OWNER, MANAGER, WORKER] = [1, 2, 3].map(() => crypto.randomUUID());
let business;

function device(userId, permissions, { data = {}, crewId, stored = null } = {}) {
  const d = { data, stored, status: null, online: true, renders: 0, asked: 0 };
  const jwt = token(userId);
  const client = createClient(API, 'anon', {
    auth: { persistSession: false }, accessToken: async () => jwt,
    global: { fetch: (url, init) => d.online ? fetch(String(url).replace('/rest/v1', ''), init) : Promise.reject(new TypeError('fetch failed')) },
  });
  d.client = client;
  d.make = () => createSync({
    client, records, businessId: business, crewId, permissions: new Set(permissions), getData: () => d.data,
    store: { get: async () => structuredClone(d.stored), set: async v => { d.stored = structuredClone(v); } },
    onStatus: s => { d.status = s; }, onChange: () => { d.renders++; },
  });
  d.start = (opts = {}) => { d.sync = d.make(); return d.sync.start({ confirmUpload: async () => { d.asked++; return true; }, backup: async b => { d.backup = b; }, ...opts }); };
  return d;
}
const event = (d, id) => d.data.events.find(e => e.id === id);

(async () => {
  sql(`insert into auth.users values ('${OWNER}'),('${MANAGER}'),('${WORKER}')`);
  const all = sql('select permission_key from krakon_permission_catalog').split('\n');
  const setup = device(OWNER, all).client;
  const created = await setup.rpc('krakon_create_business', { p_name: 'Sync Test', p_registration_country: 'GG', p_default_currency: 'GBP' });
  assert.ifError(created.error); business = created.data;
  const managerPerms = ['jobs.view', 'jobs.edit', 'crew.view', 'crew.hours.approve'], workerPerms = ['jobs.view', 'crew.hours.view_own', 'crew.availability.manage_own'];
  for (const [user, key, perms] of [[MANAGER, 'test_manager', managerPerms], [WORKER, 'test_worker', workerPerms]]) {
    const role = await setup.from('krakon_business_roles').insert({ business_id: business, role_key: key, name: key }).select().single();
    assert.ifError(role.error);
    assert.ifError((await setup.from('krakon_role_permissions').insert(perms.map(p => ({ business_id: business, role_id: role.data.id, permission_key: p, granted: true })))).error);
    sql(`insert into krakon_business_memberships (business_id,user_id,role_id) values ('${business}','${user}','${role.data.id}')`);
  }

  // First device uploads what it already has; more than one page of records.
  const many = Array.from({ length: 1100 }, (_, i) => ({ id: 'item-' + i, name: 'Item ' + i, totalQty: 1, allocations: i ? [] : [{ jobId: 'e1', qty: 1, date: '2027-03-01' }] }));
  const a = device(OWNER, all, { data: {
    events: [{ id: 'e1', name: 'Wedding', status: 'Open', date: '2027-03-01', notes: 'n', sections: { av: [] } }, { id: 'e2', name: 'Fair', status: 'Open' }],
    users: [{ id: 'u1', name: 'Sam', role: 'crew', wageSettings: { standardRate: 15, enhanced1Rate: 20 } }, { id: 'u2', name: 'Lee', role: 'crew', wageSettings: { standardRate: 30 } }],
    items: many, portalooJobs: [{ id: 'p1' }], events_other: 1,
  } });
  await a.start();
  assert.equal(a.asked, 1); assert.deepEqual([a.status.state, a.status.unsaved], ['saved', 0]);
  assert.equal(sql(`select count(*) from krakon_equipment where business_id='${business}'`), '1100');
  console.log('ok - first device uploads its records');

  const version = sql(`select sum(version) from krakon_equipment where business_id='${business}'`);
  await a.sync.sync(true);
  assert.equal(sql(`select sum(version) from krakon_equipment where business_id='${business}'`), version);
  console.log('ok - syncing without changes writes nothing');

  // Second device: has leftovers of its own, which must not be uploaded.
  const b = device(OWNER, all, { data: { events: [{ id: 'old', name: 'Leftover' }], portalooJobs: [{ id: 'keep' }], history: [{ action: 'x' }] } });
  await b.start();
  assert.equal(b.asked, 0); assert.equal(b.backup.events[0].id, 'old');
  assert.deepEqual(b.data.events.map(e => e.id), ['e1', 'e2']); assert.equal(b.data.items.length, 1100);
  assert.deepEqual(b.data.portalooJobs, [{ id: 'p1' }]); assert.equal(b.backup.portalooJobs[0].id, 'keep');
  assert.deepEqual(b.data.history, [{ action: 'x' }]);
  assert.equal(b.data.users[0].wageSettings.standardRate, 15);
  console.log('ok - second device receives everything and keeps a backup of leftovers');

  // Ordinary edit, add and delete.
  const live = event(b, 'e1');
  event(a, 'e1').name = 'Wedding (moved)'; a.data.events.push({ id: 'e3', name: 'Gig' }); a.data.events.splice(1, 1);
  await a.sync.sync(false); await b.sync.sync(true);
  assert.deepEqual(b.data.events.map(e => e.name), ['Wedding (moved)', 'Gig']);
  assert.equal(event(b, 'e1'), live, 'open screens keep the same object');
  await b.sync.sync(true); assert.equal(sql(`select deleted_at is not null from krakon_jobs where id='e2' and business_id='${business}'`), 't');
  console.log('ok - edits, additions and deletions reach the other device');

  // Two people edit the same job.
  event(a, 'e1').status = 'Complete'; event(b, 'e1').notes = 'from B'; event(b, 'e1').name = 'B name'; event(a, 'e1').name = 'A name';
  await a.sync.sync(false); await b.sync.sync(false); await a.sync.sync(true);
  for (const d of [a, b]) assert.deepEqual([event(d, 'e1').status, event(d, 'e1').notes, event(d, 'e1').name], ['Complete', 'from B', 'B name']);
  console.log('ok - simultaneous edits merge; the later save wins on the same field');

  // Lost signal, then the app is closed and reopened before signal returns.
  b.online = false; event(b, 'e3').name = 'Gig (offline edit)'; b.data.events.push({ id: 'e4', name: 'Added offline' });
  await b.sync.sync(false);
  assert.deepEqual([b.status.state, b.status.unsaved], ['offline', 2]);
  event(a, 'e3').notes = 'changed meanwhile'; await a.sync.sync(false);
  const b2 = device(OWNER, all, { data: { events: [{ id: 'stale', name: 'Old cache' }] }, stored: b.stored });
  b2.online = false; await b2.start({ linked: true });
  assert.equal(event(b2, 'e4').name, 'Added offline'); assert.equal(event(b2, 'stale'), undefined);
  b2.online = true; await b2.sync.sync(true); await a.sync.sync(true);
  assert.deepEqual([event(a, 'e3').name, event(a, 'e3').notes, event(a, 'e4').name], ['Gig (offline edit)', 'changed meanwhile', 'Added offline']);
  assert.equal(b2.status.unsaved, 0);
  console.log('ok - offline changes survive a restart and save when signal returns');

  // The reply is lost but the save went through.
  const real = b2.client.rest.fetch; let lose = true;
  b2.client.rest.fetch = async (u, i) => { const r = await real(u, i); if (lose && i.method === 'POST') { lose = false; throw new TypeError('fetch failed'); } return r; };
  b2.data.events.push({ id: 'e5', name: 'Once' }); await b2.sync.sync(false); await b2.sync.sync(false);
  assert.equal(lose, false);
  assert.equal(b2.status.unsaved, 0); assert.equal(b2.data.events.filter(e => e.id === 'e5').length, 1);
  b2.client.rest.fetch = real;
  console.log('ok - a lost reply does not duplicate records');

  // Deletion beats a concurrent edit.
  await a.sync.sync(true); a.data.events = a.data.events.filter(e => e.id !== 'e5'); event(b2, 'e5').name = 'Edited';
  await a.sync.sync(false); await b2.sync.sync(false);
  assert.equal(event(b2, 'e5'), undefined); assert.equal(b2.status.unsaved, 0);
  console.log('ok - deleting a record beats editing it');

  // Worker: sees own pay only, and can record own hours.
  sql(`update krakon_crew_members set user_id='${WORKER}' where id='u1' and business_id='${business}'`);
  const w = device(WORKER, workerPerms, { crewId: 'u1' });
  await w.start();
  assert.deepEqual(w.data.users.map(u => u.name), ['Sam']); assert.equal(w.data.users[0].wageSettings.standardRate, 15); assert.equal(w.data.items.length, 0);
  w.data.hours.push({ id: 'h1', userId: 'u1', date: '2027-03-01', minutes: 60, rateType: 'standard', rateSnapshot: 999, status: 'Draft', segments: [{ start: '09:00', finish: '10:00', rateType: 'enhanced1', rateSnapshot: 999 }] });
  w.data.users[0].wageSettings.standardRate = 999;
  await w.sync.sync(true);
  assert.equal(w.status.state, 'saved');
  assert.deepEqual([w.data.hours[0].rateSnapshot, w.data.hours[0].segments[0].rateSnapshot], [15, 20]);
  assert.equal(sql(`select standard_rate from krakon_crew_pay where crew_id='u1' and business_id='${business}'`), '15');
  console.log('ok - worker saves own hours but cannot set own pay');

  // Manager without pay access approves; app placeholders must not overwrite pay.
  const m = device(MANAGER, managerPerms); await m.start();
  assert.equal(m.data.users[1].wageSettings, undefined);
  m.data.users.forEach(u => { u.wageSettings = { standardRate: 0 }; }); m.data.hours[0].rateSnapshot = 15; m.data.hours[0].status = 'Approved';
  await m.sync.sync(true); assert.equal(m.status.state, 'saved');
  assert.equal(sql(`select string_agg(standard_rate::text, ',' order by crew_id) from krakon_crew_pay where business_id='${business}'`), '15,30');
  w.data.hours[0].minutes = 600; await w.sync.sync(false);
  assert.equal(w.status.state, 'refused'); assert.equal(sql(`select minutes from krakon_timesheets where id='h1' and business_id='${business}'`), '60');
  console.log('ok - approval locks hours, and hidden pay is never overwritten');

  // Owner changes a timesheet's segments and rate together.
  await a.sync.sync(true); a.data.hours[0].segments.push({ start: '10:00', finish: '11:00', rateType: 'standard', rateSnapshot: 33 }); await a.sync.sync(true);
  assert.equal(sql(`select segment_rates from krakon_timesheet_pay where timesheet_id='h1' and business_id='${business}'`), '[20, 33]');
  console.log('ok - an owner can set a specific rate');

  // One bad record is reported and does not block the rest.
  a.data.events.push({ id: 'bad', name: 'x\u0000y' }, { id: 'good', name: 'Fine' }); await a.sync.sync(false);
  assert.equal(a.status.state, 'refused'); assert.equal(a.status.issues.length, 1);
  assert.equal(sql(`select count(*) from krakon_jobs where id='good' and business_id='${business}'`), '1');
  assert.ok(event(a, 'bad'), 'the record is still on the device');
  console.log('ok - a record that cannot be saved is reported, kept, and does not block others');

  // A device that last saved before Portaloo jobs, hires and pricing were synced.
  const old = device(OWNER, all, { data: a.data && structuredClone(b.data), stored: structuredClone(b.stored) });
  for (const t of Object.keys(old.stored.local)) if (/portaloo|hires|rates|settings|claims|notes|marquee|maintenance|defects/.test(t)) { delete old.stored.local[t]; delete old.stored.base[t]; delete old.stored.cursor[t]; }
  old.data.portalooJobs = [{ id: 'only-here', name: 'Seafront' }];
  old.data.v51 = { hireVehicles: [{ id: 'hire-1', vanId: 'v', customer: 'Kim' }], vehicleFiles: [{ id: 'photo' }] };
  old.data.krakonPricing = { currency: 'GBP', vat: { enabled: true }, rates: [{ id: 'r1', name: 'PA', dayRate: 50 }] };
  await old.start({ linked: true });
  assert.deepEqual(old.data.portalooJobs.map(j => j.id).sort(), ['only-here', 'p1']);
  assert.deepEqual(old.data.v51.vehicleFiles, [{ id: 'photo' }]);
  assert.equal(sql(`select (select count(*) from krakon_portaloo_jobs where id='only-here') || (select customer_name from krakon_vehicle_hires where id='hire-1' and business_id='${business}') || (select day_rate from krakon_rates where id='r1' and business_id='${business}') || (select details->'vat'->>'enabled' from krakon_app_settings where id='pricing' and business_id='${business}')`), '1Kim50true');
  console.log('ok - updating the app keeps and uploads records it used to hold only on the device');

  // Another device's default settings do not overwrite the business's.
  const fresh = device(OWNER, all, { data: { krakonPricing: { currency: 'GBP', vat: { enabled: false }, rates: [] } } }); await fresh.start({ linked: true });
  assert.equal(fresh.data.krakonPricing.vat.enabled, true); assert.equal(fresh.data.krakonPricing.rates[0].dayRate, 50);
  fresh.data.krakonPricing.vat.registrationNumber = '123'; await fresh.sync.sync(true); await old.sync.sync(true);
  assert.equal(old.data.krakonPricing.vat.registrationNumber, '123');
  console.log('ok - pricing settings are shared, and new devices take the saved ones');

  // Access removed: records disappear from the device on next load.
  sql(`update krakon_business_memberships set status='suspended' where user_id='${WORKER}'`);
  const w2 = device(WORKER, workerPerms, { crewId: 'u1', data: w.data, stored: w.stored }); await w2.start({ linked: true });
  assert.equal(w2.data.events.length + w2.data.users.length, 0);
  console.log('ok - losing access clears the records from the device');
  console.log('Cloud sync integration tests passed');
})().catch(e => { console.error(e); process.exit(1); });
