// Drives the real app in a browser against the local API.
//   POSTGREST_BIN=… NODE_PATH=… supabase/tests/run.sh node tests/cloud-app.e2e.js [screenshot folder]
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2];
const API = `http://127.0.0.1:${process.env.API_PORT}`;
const sql = q => execSync(process.env.TEST_PSQL, { input: q }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = sub => { const body = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }); return body + '.' + crypto.createHmac('sha256', process.env.API_JWT_SECRET).update(body).digest('base64url'); };
const people = { 'owner@example.com': crypto.randomUUID(), 'crew@example.com': crypto.randomUUID() };
const supabaseJs = fs.readFileSync(require.resolve('@supabase/supabase-js').replace(/dist.*/, 'dist/umd/supabase.js'));
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };

(async () => {
  Object.values(people).forEach(id => sql(`insert into auth.users values ('${id}')`));
  const [owner, crew] = Object.values(people);
  const biz = sql(`select set_config('request.jwt.claim.sub','${owner}',false); select krakon_create_business('Browser Test','GG','GBP');`).split('\n').pop();
  const role = sql(`insert into krakon_business_roles (business_id,role_key,name) values ('${biz}','crew','Site crew') returning id`);
  sql(`insert into krakon_role_permissions (business_id,role_id,permission_key) select '${biz}','${role}',unnest(array['jobs.view','crew.hours.view_own','crew.availability.manage_own']);
       insert into krakon_business_memberships (business_id,user_id,role_id) values ('${biz}','${crew}','${role}')`);

  const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.css': 'text/css' };
  const server = http.createServer((q, r) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const site = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];

  async function open(email, seed) {
    const context = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(email + ': ' + e.message));
    page.dialogs = [];
    page.on('dialog', d => { page.dialogs.push(d.message()); d.accept(); });
    await context.route(u => u.host !== new URL(site).host, async route => {
      const request = route.request(), url = new URL(request.url());
      if (page.offline) return route.abort('internetdisconnected');
      if (url.href.includes('@supabase/supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: supabaseJs });
      if (!url.host.endsWith('.supabase.co')) return route.abort();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      if (url.pathname.startsWith('/auth/v1/token')) {
        const who = (request.postDataJSON() || {}).email || email, id = people[who];
        return route.fulfill({ headers: cors, json: { access_token: token(id), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: { id, email: who, aud: 'authenticated', role: 'authenticated' } } });
      }
      if (url.pathname.startsWith('/auth/v1/')) return route.fulfill({ status: 200, headers: cors, json: {} });
      const headers = { ...request.headers() }; delete headers.host; delete headers.origin;
      const reply = await fetch(API + url.pathname.replace('/rest/v1', '') + url.search, { method: request.method(), headers, body: request.postData() || undefined });
      await route.fulfill({ status: reply.status, headers: { ...cors, 'content-type': reply.headers.get('content-type') || 'application/json' }, body: Buffer.from(await reply.arrayBuffer()) });
    });
    // Start as an existing device: demo records plus one real entry.
    if (seed) await page.addInitScript(([key, value]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem(key, value); } },
      ['krakon_app_data_v1_' + biz, JSON.stringify(seed)]);
    await page.goto(site);
    await page.fill('#kaEmail', email); await page.fill('#kaPassword', 'x'); await page.click('#kaSubmit');
    await page.click('.ka-business');
    await opened(page);
    return page;
  }
  const opened = page => page.waitForFunction(() => window.KrakonIdentity && document.getElementById('krakonAuthGate')?.style.display === 'none', null, { timeout: 20000 });
  const settle = page => page.evaluate(() => KrakonApp.sync(true));
  const shot = (page, name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name + '.png') });

  const phone1 = await open('owner@example.com', { events: [{ id: 'd1', name: 'DEMO', demo: true }], vans: [{ id: 'van-real', name: 'Sprinter' }], portalooJobs: [{ id: 'dp', name: 'DEMO loos', demo: true }] });
  assert.deepEqual(await phone1.evaluate(() => [data.events.length, data.portalooJobs.length, data.vans.map(v => v.name)]), [0, 0, ['Sprinter']]);
  assert.ok(phone1.dialogs[0].includes('1 record(s)'));
  console.log('ok - existing records upload once agreed; demo records do not');
  assert.deepEqual(await phone1.evaluate(() => [can('jobs.delete'), can('settings.manage'), can('users.switch'), isDirector(), currentUserName()]), [true, true, false, true, 'owner@example.com']);
  await shot(phone1, '1-owner-home');

  // Create a job and a crew member through the app's own forms.
  await phone1.evaluate(() => newEventJob());
  await phone1.fill('#e_name', 'Harbour Festival'); await phone1.fill('#e_date', '2027-03-06');
  await phone1.fill('#e_end_date', '2027-03-07');
  await phone1.evaluate(() => addEventJob());
  assert.equal(await phone1.evaluate(() => data.events.length), 1, phone1.dialogs.join(' | '));
  await phone1.evaluate(() => { data.users.push({ id: 'user-sam', name: 'Sam', role: 'crew', wageSettings: { standardRate: 17 } }, { id: 'user-lee', name: 'Lee', role: 'crew', wageSettings: { standardRate: 31 } }); save(); });
  await phone1.waitForTimeout(1500); // the automatic save, not an explicit sync
  assert.equal(sql(`select name from krakon_jobs where business_id='${biz}'`), 'Harbour Festival');
  console.log('ok - changes save automatically');

  const phone2 = await open('owner@example.com');
  assert.deepEqual(await phone2.evaluate(() => [data.events[0].name, data.users.length]), ['Harbour Festival', 2]);
  await phone2.evaluate(() => showPage('events'));
  assert.ok((await phone2.locator('#events').innerText()).includes('Harbour Festival'));
  await shot(phone2, '2-second-phone');
  await phone1.evaluate(() => { data.events[0].name = 'Harbour Festival 2027'; save(); }); await settle(phone1); await settle(phone2);
  assert.ok((await phone2.locator('#events').innerText()).includes('Harbour Festival 2027'));
  console.log('ok - a second phone shows the same jobs and refreshes on screen');

  // Rota screens call persist(), which used to do nothing.
  await phone1.evaluate(() => { data.staffCalendar.push({ id: 'sc_1', userId: 'user-sam', kind: 'Holiday', startDate: '2027-04-01', endDate: '2027-04-02' }); persist(); });
  await phone1.waitForTimeout(1500);
  assert.equal(sql(`select kind from krakon_shifts where business_id='${biz}'`), 'Holiday');
  console.log('ok - rota changes are saved');

  phone1.offline = true;
  await phone1.evaluate(() => { data.events[0].notes = 'No signal here'; save(); });
  await phone1.waitForFunction(() => { const p = document.getElementById('krakonSyncStatus'); return p && !p.hidden && /waiting to save/.test(p.textContent); });
  await shot(phone1, '3-no-signal');
  phone1.offline = false; await settle(phone1);
  assert.equal(await phone1.evaluate(() => document.getElementById('krakonSyncStatus').hidden), true);
  assert.equal(sql(`select details->>'notes' from krakon_jobs where business_id='${biz}'`), 'No signal here');
  console.log('ok - no signal is shown, and changes save when it returns');

  await phone1.reload(); await opened(phone1);
  assert.equal(await phone1.evaluate(() => data.events[0].notes), 'No signal here');
  await phone1.evaluate(() => { showPage('settings'); }); await phone1.locator('#backstageAccessSettings').scrollIntoViewIfNeeded();
  assert.ok((await phone1.locator('#backstageAccessSettings').innerText()).includes('owner@example.com · Owner'));
  await shot(phone1, '4-account');
  console.log('ok - reload keeps data; settings show the real account');

  sql(`update krakon_crew_members set user_id='${crew}' where id='user-sam' and business_id='${biz}'`);
  const sam = await open('crew@example.com');
  assert.deepEqual(await sam.evaluate(() => [currentUserName(), isDirector(), can('jobs.create'), can('jobs.view'), can('crew.pay.manage'), can('roles.manage'), data.users.map(u => u.name), data.users[0].wageSettings.standardRate, data.events.length]),
    ['Sam', false, false, true, false, false, ['Sam'], 17, 1]);
  assert.equal(await sam.locator('.menu-drawer-link[data-page="crewManagement"]').evaluateAll(l => l.every(x => x.hidden)), true);
  await sam.evaluate(() => { data.hours.push({ id: 'h1', userId: 'user-sam', date: '2027-03-06', start: '09:00', finish: '10:00', minutes: 60, rateType: 'standard', rateSnapshot: 17, status: 'Draft', segments: [], jobs: [] }); save(); }); await settle(sam);
  assert.equal(sql(`select crew_id from krakon_timesheets where business_id='${biz}'`), 'user-sam');
  console.log('ok - crew get their real role, only their own record, and can log hours');

  await sam.evaluate(() => showPage('dashboard'));
  assert.deepEqual(await sam.locator('.pwa-nav button:visible').evaluateAll(l => l.map(b => b.dataset.navPage)), ['dashboard', 'events', 'more']);
  await shot(sam, '5-crew-home');

  // Shared device: the owner signs in after Sam, using the app's own buttons.
  await sam.evaluate(() => showPage('settings'));
  await sam.click('#backstageAccessSettings [data-act="out"]');
  await sam.waitForSelector('#kaLogin:visible');
  await sam.fill('#kaEmail', 'owner@example.com'); await sam.fill('#kaPassword', 'x'); await sam.click('#kaSubmit'); await sam.click('.ka-business'); await opened(sam);
  assert.deepEqual(await sam.evaluate(() => [currentUserName(), data.users.length, data.vans.length]), ['owner@example.com', 2, 1]);
  assert.deepEqual(sam.dialogs, []);
  assert.equal(sql(`select count(*) from krakon_crew_members where business_id='${biz}' and deleted_at is null`), '2');
  console.log('ok - people can share a device without mixing up records');

  assert.equal(phone1.dialogs.length + phone2.dialogs.length, 1, 'only the upload question');
  assert.deepEqual(errors, []);
  await browser.close(); server.close();
  console.log('Browser tests passed');
})().catch(e => { console.error(e); process.exit(1); });
