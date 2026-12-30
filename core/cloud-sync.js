/* Keeps the app's `data` object and the KRAKON Core tables in step.
 *
 * How it works
 *   base   what the server last told us, with each row's version number
 *   local  what is in the app now, converted to rows
 * Any difference is an unsaved change. Both are kept in device storage, so
 * unsaved changes survive losing signal or closing the app.
 *
 * If someone else changed the same record, the two edits are merged field by
 * field. Where both changed the same field, the later save wins. A deletion
 * wins over an edit. The database, not this file, enforces permissions.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KrakonCloudSync = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PAGE = 500, BATCH = 100, MAX_ROUNDS = 5;
  const clone = v => JSON.parse(JSON.stringify(v));
  // Key order differs between the browser and the database, so sort it.
  const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x);
  const same = (a, b) => stable(a) === stable(b);

  // Which permissions let someone write each table. This only avoids sending
  // changes that would be refused; the database has the final say.
  const WRITE = {
    krakon_customers: ['customers.manage'], krakon_jobs: ['jobs.manage', 'jobs.edit'],
    krakon_job_av_sheets: ['jobs.manage', 'jobs.edit'], krakon_crew_members: ['crew.manage'],
    krakon_crew_private: ['crew.manage'], krakon_crew_pay: ['crew.pay.manage'],
    krakon_timesheets: ['crew.hours.approve'], krakon_timesheet_pay: ['crew.pay.manage'],
    krakon_shifts: ['crew.schedule'], krakon_shift_requests: ['crew.schedule'],
    krakon_tasks: ['jobs.manage', 'jobs.edit'],
    krakon_equipment: ['equipment.manage', 'equipment.edit', 'equipment.stock'],
    krakon_equipment_allocations: ['equipment.manage', 'equipment.stock'], krakon_vehicles: ['vehicles.manage'],
    krakon_portaloo_jobs: ['jobs.manage', 'jobs.edit'], krakon_marquee_jobs: ['jobs.manage', 'jobs.edit'],
    krakon_dry_hires: ['equipment.manage', 'equipment.stock'], krakon_vehicle_hires: ['vehicles.manage'],
    krakon_vehicle_maintenance: ['vehicles.manage'], krakon_vehicle_defects: ['vehicles.manage'],
    krakon_expense_claims: ['payments.manage'], krakon_rota_notes: ['crew.schedule'], krakon_rates: ['pricing.manage_rates'],
    'krakon_app_settings/pricing': ['pricing.manage_rates'], 'krakon_app_settings/lists': ['equipment.manage'],
  };
  const SETTINGS = 'krakon_app_settings';
  const WRITE_OWN = { krakon_timesheets: 'crew.hours.view_own', krakon_shifts: 'crew.availability.manage_own', krakon_expense_claims: 'expenses.claim_own', krakon_rota_notes: 'crew.availability.manage_own' };

  class OfflineError extends Error {}

  /* options:
   *   client       supabase-js client
   *   records      core/cloud-records.js
   *   businessId, crewId, permissions (Set)
   *   getData      returns the app's live data object
   *   store        { get(), set(value) } device storage for this user and business
   *   isOnline     optional; false means do not try the network
   *   onChange     called after server changes were put into the app's data
   *   onStatus     called with { state, unsaved, issues, message } */
  function createSync(options) {
    const { client, records, businessId, crewId, permissions, getData, store } = options;
    const onChange = options.onChange || (() => {}), onStatus = options.onStatus || (() => {}), isOnline = options.isOnline || (() => true);
    const T = records.TABLE_ORDER;
    const empty = () => T.reduce((o, t) => { o[t] = {}; return o; }, {});
    let base = empty(), cursor = {}, refused = {}, running = null, again = false, ready = false;

    const contentOf = (table, row) => records.COLUMNS[table].reduce((o, c) => { o[c] = row[c] === undefined ? null : row[c]; return o; }, {});
    const canWrite = (table, content, key) => (WRITE[table] || WRITE[table + '/' + key]).some(p => permissions.has(p)) ||
      !!(WRITE_OWN[table] && crewId && content.crew_id === crewId && permissions.has(WRITE_OWN[table]));

    // --- app data <-> rows ---
    function readLocal() {
      const result = records.toTables(clone(getData()), businessId), rows = empty();
      for (const t of T) for (const row of result.tables[t]) rows[t][row[records.keyColumn(t)]] = contentOf(t, row);
      return { rows, problems: result.problems };
    }
    function writeLocal(rows, problems) {
      const tables = {};
      for (const t of T) tables[t] = Object.entries(rows[t]).map(([key, content]) => Object.assign({ [records.keyColumn(t)]: key }, content));
      const next = records.fromTables(clone(tables)), data = getData();
      for (const name of records.COLLECTIONS) {
        const existingList = records.getList(data, name), current = Array.isArray(existingList) ? existingList : records.setList(data, name, []);
        const byId = new Map();
        current.forEach(r => { if (r && typeof r === 'object' && !byId.has(r.id)) byId.set(r.id, r); });
        const incoming = records.getList(next, name), list = incoming.map(record => {
          const existing = byId.get(record.id);
          if (!existing) return record;
          // Update in place: open screens may be holding this object.
          if (!same(existing, record)) {
            Object.keys(existing).forEach(k => { if (!(k in record)) delete existing[k]; });
            Object.assign(existing, record);
          }
          return existing;
        });
        // Records that cannot be stored stay on this device.
        const kept = (problems || []).filter(p => p.collection === name && p.record && !(p.id && incoming.some(r => r.id === p.id))).map(p => p.record);
        current.splice(0, current.length, ...list, ...kept);
      }
      records.writeSettings(data, clone(tables[SETTINGS]));
    }

    // --- differences ---
    function changes(local) {
      const ops = [], unstorable = new Set(local.problems.map(p => String(p.id)));
      for (const t of T) {
        for (const [key, content] of Object.entries(local.rows[t])) {
          const b = base[t][key];
          if (b && same(b.content, content)) continue;
          if (!canWrite(t, content, key)) continue;
          ops.push({ table: t, key, type: b ? 'update' : 'insert', content, version: b && b.version });
        }
        for (const [key, b] of Object.entries(base[t])) {
          if (key in local.rows[t] || unstorable.has(key) || !canWrite(t, b.content, key)) continue;
          ops.push({ table: t, key, type: 'delete', content: b.content, version: b.version });
        }
      }
      return ops;
    }
    const opId = op => op.table + '/' + op.key;
    const fingerprint = op => op.type + stable(op.content);
    const isRefused = op => refused[opId(op)] && refused[opId(op)].fingerprint === fingerprint(op);

    // Field-by-field merge. `details` is merged one level down.
    function merge(before, mine, theirs) {
      const pick = (b, m, s) => {
        const out = {};
        for (const k of new Set([...Object.keys(s), ...Object.keys(m)])) {
          const value = same(m[k], b[k]) ? s[k] : m[k];
          if (value !== undefined) out[k] = value;
        }
        return out;
      };
      const b = before || {}, merged = pick(b, mine, theirs);
      if (mine.details) merged.details = pick(b.details || {}, mine.details, theirs.details || {});
      return merged;
    }
    // Takes rows from the server into both `base` and the app's data.
    function accept(incoming) {
      if (!incoming.length) return false;
      const local = readLocal();
      let changed = false;
      for (const { table, row } of incoming) {
        const key = row[records.keyColumn(table)], b = base[table][key], mine = local.rows[table][key];
        if (b && b.version >= row.version) continue;
        if (row.deleted_at) {
          delete base[table][key];
          if (mine) { delete local.rows[table][key]; changed = true; }
          continue;
        }
        const theirs = contentOf(table, row);
        base[table][key] = { content: theirs, version: row.version };
        if (b && !mine) { if (!canWrite(table, theirs, key)) { local.rows[table][key] = theirs; changed = true; } continue; }
        // A new device's default settings must not overwrite the business's.
        const next = mine && canWrite(table, mine, key) && !(table === SETTINGS && !b) ? merge(b && b.content, mine, theirs) : theirs;
        if (!mine || !same(mine, next)) { local.rows[table][key] = next; changed = true; }
      }
      if (changed) writeLocal(local.rows, local.problems);
      return changed;
    }

    // --- network ---
    async function call(query) {
      let result;
      // Otherwise an expired sign-in can wait half a minute before failing.
      if (!isOnline()) throw new OfflineError('You are offline.');
      try { result = await query; } catch (e) { throw new OfflineError('No connection to KRAKON.'); }
      const { error, status } = result;
      if (error && (!status || status >= 500 || status === 429 || status === 408)) throw new OfflineError('No connection to KRAKON.');
      // An expired sign-in must not be mistaken for a refused change.
      if (error && status === 401) throw new OfflineError('Your sign-in has expired. Sign in again to save changes.');
      return result;
    }
    const byKey = (query, op) => query.eq('business_id', businessId).eq(records.keyColumn(op.table), op.key);

    async function fetchTable(table, since) {
      const rows = [], key = records.keyColumn(table);
      // Page by key, not offset, so rows changing meanwhile cannot be skipped.
      for (let last = null; ; last = rows[rows.length - 1][key]) {
        let q = client.from(table).select('*').eq('business_id', businessId);
        q = since ? q.gte('updated_at', since) : q.is('deleted_at', null);
        if (last !== null) q = q.gt(key, last);
        const { data, error } = await call(q.order(key).limit(PAGE));
        if (error) throw new Error('Could not load ' + table + ': ' + error.message);
        rows.push(...data);
        if (data.length < PAGE) return rows;
      }
    }
    async function fetchAll(incremental) {
      const results = await Promise.all(T.map(t => {
        // Look back a little: a slow save can appear with an earlier timestamp.
        const since = incremental && cursor[t] && new Date(Date.parse(cursor[t]) - 15000).toISOString();
        return fetchTable(t, since);
      }));
      const incoming = [];
      T.forEach((t, i) => results[i].forEach(row => {
        incoming.push({ table: t, row });
        if (!cursor[t] || Date.parse(row.updated_at) > Date.parse(cursor[t])) cursor[t] = row.updated_at;
      }));
      return incoming;
    }

    const saved = (table, row) => { base[table][row[records.keyColumn(table)]] = { content: contentOf(table, row), version: row.version }; };
    const refuse = (op, reason) => { refused[opId(op)] = { fingerprint: fingerprint(op), table: op.table, key: op.key, reason }; };
    const fullRow = op => Object.assign({ business_id: businessId, [records.keyColumn(op.table)]: op.key }, op.content);
    // The server creates timesheet pay rows itself, so these must be upserts.
    const insertQuery = (table, rows) => table === 'krakon_timesheet_pay'
      ? client.from(table).upsert(rows, { onConflict: 'business_id,timesheet_id' }).select()
      : client.from(table).insert(rows).select();

    // Someone else got there first, or the change is not allowed.
    async function resolve(op, reason) {
      const { data } = await call(byKey(client.from(op.table).select('*'), op).maybeSingle());
      if (!data) { refuse(op, reason || 'You do not have permission to save this change.'); return false; }
      if (data.deleted_at && op.type === 'insert') {
        const restored = await call(byKey(client.from(op.table).update(Object.assign({ deleted_at: null }, op.content)), op).select());
        if (restored.error || !restored.data.length) { refuse(op, 'This record was deleted.'); return false; }
        saved(op.table, restored.data[0]);
        return false;
      }
      if (op.version && data.version === op.version) { refuse(op, reason || 'You do not have permission to save this change.'); return false; }
      return accept([{ table: op.table, row: data }]);
    }
    async function sendOne(op) {
      if (op.type === 'insert') {
        const { data, error } = await call(insertQuery(op.table, [fullRow(op)]));
        if (!error) { data.forEach(r => saved(op.table, r)); return false; }
        if (error.code === '23505') return resolve(op, error.message);
        refuse(op, error.message);
        return false;
      }
      const patch = op.type === 'delete' ? { deleted_at: new Date().toISOString() } : op.content;
      const { data, error } = await call(byKey(client.from(op.table).update(patch), op).eq('version', op.version).select());
      if (error) { refuse(op, error.message); return false; }
      if (!data.length) return resolve(op);
      if (op.type === 'delete') delete base[op.table][op.key]; else saved(op.table, data[0]);
      return false;
    }
    async function push() {
      let changed = false;
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const ops = changes(readLocal()).filter(op => !isRefused(op));
        if (!ops.length) return changed;
        for (const t of T) {
          const mine = ops.filter(o => o.table === t), inserts = mine.filter(o => o.type === 'insert');
          for (let i = 0; i < inserts.length; i += BATCH) {
            const batch = inserts.slice(i, i + BATCH);
            const { data, error } = await call(insertQuery(t, batch.map(fullRow)));
            if (!error) data.forEach(r => saved(t, r));
            else for (const op of batch) changed = await sendOne(op) || changed;
          }
          for (const op of mine) if (op.type !== 'insert') changed = await sendOne(op) || changed;
        }
        await remember();
      }
      return changed;
    }

    // --- device storage and status ---
    const remember = () => store.set({ base, cursor, local: readLocal().rows });
    function status(state, message) {
      const ops = changes(readLocal());
      for (const id of Object.keys(refused)) if (!ops.some(op => opId(op) === id && isRefused(op))) delete refused[id];
      const issues = Object.values(refused).map(({ table, key, reason }) => ({ table, key, reason }));
      const unsaved = ops.length;
      onStatus({ state: state === 'saved' && issues.length ? 'refused' : state, unsaved, issues, message });
    }

    async function run(pull) {
      let changed = false;
      try {
        await remember();
        if (changes(readLocal()).some(op => !isRefused(op))) status('saving');
        changed = await push();
        if (pull) { changed = accept(await fetchAll(true)) || changed; changed = await push() || changed; }
        await remember();
        status('saved');
      } catch (e) {
        await Promise.resolve(remember()).catch(() => {});
        status(e instanceof OfflineError ? 'offline' : 'error', e.message);
      }
      if (changed) onChange();
    }
    /* Saves local changes and, if `pull`, fetches other people's. Never
     * rejects: problems are reported through onStatus. */
    function sync(pull) {
      if (!ready) return Promise.resolve();
      if (running) { again = again || (pull ? 'pull' : 'push'); return running; }
      running = run(pull).catch(e => onStatus({ state: 'error', unsaved: 0, issues: [], message: e.message })).then(() => {
        running = null;
        const next = again; again = false;
        return next ? sync(next === 'pull') : undefined;
      });
      return running;
    }

    /* Loads the workspace. `confirmUpload(count)` is asked, once, whether to
     * upload records already on this device when the workspace is empty.
     * `linked` means this device's records already came from the cloud. */
    async function start({ linked, confirmUpload, backup }) {
      const remembered = await store.get();
      if (remembered) {
        base = Object.assign(empty(), remembered.base);
        cursor = remembered.cursor || {};
        // Tables added since this device last saved: keep what the device holds.
        const known = remembered.local || {}, device = readLocal().rows;
        writeLocal(T.reduce((o, t) => { o[t] = known[t] || device[t]; return o; }, {}), []);
        try {
          const before = base, incoming = await fetchAll(false);
          const visible = new Set(incoming.map(i => i.table + '/' + i.row[records.keyColumn(i.table)]));
          accept(incoming);
          // Rows no longer visible were deleted, or access to them was removed.
          const local = readLocal();
          for (const t of T) for (const key of Object.keys(before[t])) if (!visible.has(t + '/' + key)) { delete base[t][key]; delete local.rows[t][key]; }
          writeLocal(local.rows, local.problems);
        } catch (e) {
          if (!(e instanceof OfflineError)) throw e;
          ready = true; status('offline', e.message); onChange();
          return { offline: true };
        }
      } else {
        const incoming = await fetchAll(false), local = readLocal();
        const count = T.filter(t => t !== SETTINGS).reduce((n, t) => n + Object.keys(local.rows[t]).length, 0);
        const upload = !linked && count > 0 && !incoming.length && await confirmUpload(count);
        if (!upload) {
          if (!linked && count > 0 && backup) await backup(clone(getData()));
          writeLocal(empty(), []);
          accept(incoming);
        }
      }
      ready = true;
      await remember();
      onChange();
      await sync(false);
      return { offline: false };
    }

    return { start, sync, remember, unsaved: () => changes(readLocal()).length };
  }

  return { createSync, OfflineError };
});
