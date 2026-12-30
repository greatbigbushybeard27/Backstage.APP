/* Converts between the app's single `data` object and the KRAKON Core tables
 * (supabase/migrations/20261230141441 and 20261230144936).
 *
 * Pure functions: no network or storage. core/cloud-sync.js does the syncing.
 *
 * A field moves to a column only when the column holds it exactly. Anything
 * else (such as an empty date) stays in `details`, so nothing is lost.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KrakonCloudRecords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const fits = {
    text: v => typeof v === 'string',
    amount: v => typeof v === 'number' && Number.isFinite(v) && v >= 0,
    percent: v => fits.amount(v) && v <= 100,
    date: v => {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      const d = new Date(v + 'T00:00:00Z');
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    },
    list: v => Array.isArray(v) && v.every(x => typeof x === 'string'),
  };

  // app field -> [column, type]
  const booking = {
    name: ['name', 'text'], status: ['status', 'text'], progress: ['progress', 'text'],
    date: ['start_date', 'date'], onsiteDate: ['onsite_date', 'date'], endDate: ['end_date', 'date'],
    what3words: ['what3words', 'text'], userIds: ['crew_ids', 'list'], vanIds: ['vehicle_ids', 'list'],
  };
  const FIELDS = {
    krakon_customers: { name: ['name', 'text'], type: ['customer_type', 'text'], email: ['email', 'text'], phone: ['phone', 'text'] },
    krakon_jobs: Object.assign({ displayRef: ['display_ref', 'text'], customerId: ['customer_id', 'text'], avJobId: ['av_sheet_id', 'text'] }, booking),
    krakon_job_av_sheets: booking,
    krakon_crew_members: { name: ['name', 'text'], role: ['role', 'text'], staffType: ['staff_type', 'text'] },
    krakon_crew_private: {},
    krakon_crew_pay: { standardRate: ['standard_rate', 'amount'], enhanced1Rate: ['enhanced1_rate', 'amount'], enhanced2Rate: ['enhanced2_rate', 'amount'], taxPercent: ['tax_percent', 'percent'] },
    krakon_timesheets: { userId: ['crew_id', 'text'], date: ['work_date', 'date'], start: ['start_time', 'text'], finish: ['finish_time', 'text'], minutes: ['minutes', 'amount'], rateType: ['rate_type', 'text'], status: ['status', 'text'] },
    krakon_shifts: { userId: ['crew_id', 'text'], kind: ['kind', 'text'], status: ['status', 'text'], startDate: ['start_date', 'date'], endDate: ['end_date', 'date'], requestId: ['request_id', 'text'] },
    krakon_shift_requests: { title: ['title', 'text'], status: ['status', 'text'], startDate: ['start_date', 'date'], endDate: ['end_date', 'date'], jobId: ['job_id', 'text'] },
    krakon_tasks: { title: ['title', 'text'], status: ['status', 'text'], due: ['due_date', 'date'] },
    krakon_equipment: { name: ['name', 'text'], asset: ['asset', 'text'], category: ['category', 'text'], serial: ['serial', 'text'], qrCode: ['qr_code', 'text'], location: ['location', 'text'], status: ['status', 'text'], totalQty: ['total_qty', 'amount'] },
    krakon_equipment_allocations: { jobId: ['job_id', 'text'], sourceType: ['source_type', 'text'], qty: ['qty', 'amount'], date: ['start_date', 'date'], endDate: ['end_date', 'date'], status: ['status', 'text'] },
    krakon_vehicles: { name: ['name', 'text'], registration: ['registration', 'text'] },
    krakon_portaloo_jobs: { name: ['name', 'text'], displayRef: ['display_ref', 'text'], status: ['status', 'text'], startDate: ['start_date', 'date'], endDate: ['end_date', 'date'], nextServiceDate: ['next_service_date', 'date'], what3words: ['what3words', 'text'], userIds: ['crew_ids', 'list'], vehicleIds: ['vehicle_ids', 'list'] },
    krakon_marquee_jobs: { name: ['name', 'text'], status: ['status', 'text'], progress: ['progress', 'text'], date: ['start_date', 'date'], endDate: ['end_date', 'date'], what3words: ['what3words', 'text'], userIds: ['crew_ids', 'list'], vanIds: ['vehicle_ids', 'list'] },
    krakon_dry_hires: { customerName: ['customer_name', 'text'], status: ['status', 'text'], collectionDate: ['collection_date', 'date'], returnDate: ['return_date', 'date'], hireCharge: ['hire_charge', 'amount'], deposit: ['deposit', 'amount'] },
    krakon_vehicle_hires: { vanId: ['vehicle_id', 'text'], customer: ['customer_name', 'text'], customerId: ['customer_id', 'text'], status: ['status', 'text'], start: ['start_date', 'date'], end: ['end_date', 'date'] },
    krakon_vehicle_maintenance: { vehicleId: ['vehicle_id', 'text'], type: ['work_type', 'text'], status: ['status', 'text'], date: ['work_date', 'date'], cost: ['cost', 'amount'] },
    krakon_vehicle_defects: { vehicleId: ['vehicle_id', 'text'], priority: ['priority', 'text'], status: ['status', 'text'] },
    krakon_expense_claims: { ownerId: ['crew_id', 'text'], status: ['status', 'text'], purchaseDate: ['purchase_date', 'date'], amount: ['amount', 'amount'], currency: ['currency', 'text'], jobId: ['job_id', 'text'] },
    krakon_rota_notes: { userId: ['crew_id', 'text'], date: ['note_date', 'date'], text: ['note', 'text'] },
    krakon_rates: { name: ['name', 'text'], category: ['category', 'text'], unit: ['unit', 'text'], vatCode: ['vat_code', 'text'], dayRate: ['day_rate', 'amount'], weekRate: ['week_rate', 'amount'], weekendRate: ['weekend_rate', 'amount'] },
    krakon_app_settings: {},
  };
  const SIMPLE = {
    customers: 'krakon_customers', events: 'krakon_jobs', jobs: 'krakon_job_av_sheets',
    staffCalendar: 'krakon_shifts', staffRequests: 'krakon_shift_requests',
    tasks: 'krakon_tasks', vans: 'krakon_vehicles',
    portalooJobs: 'krakon_portaloo_jobs', marqueeJobs: 'krakon_marquee_jobs', dryHireBookings: 'krakon_dry_hires',
    'v51.hireVehicles': 'krakon_vehicle_hires', vehicleMaintenance: 'krakon_vehicle_maintenance', vehicleDefects: 'krakon_vehicle_defects',
    expenseClaims: 'krakon_expense_claims', staffCalendarNotes: 'krakon_rota_notes', 'krakonPricing.rates': 'krakon_rates',
  };
  const EQUIPMENT = {
    items: 'general', portalooEquipment: 'portaloo', furnitureProps: 'furniture', powerEquipment: 'power',
    paChillersEquipment: 'pa_chillers', marqueeEquipment: 'marquee', handlingEquipment: 'handling',
  };
  const HANDLED = new Set([...Object.keys(SIMPLE), ...Object.keys(EQUIPMENT), 'users', 'hours']);
  // Some lists sit one level down, such as data.v51.hireVehicles.
  function getList(data, name) {
    const [first, second] = name.split('.');
    return second ? (isObject(data[first]) ? data[first][second] : undefined) : data[first];
  }
  function setList(data, name, value) {
    const [first, second] = name.split('.');
    if (!second) data[first] = value;
    else { if (!isObject(data[first])) data[first] = {}; data[first][second] = value; }
    return value;
  }
  // Single values, stored as one row each: row id -> where its fields live.
  const SETTINGS = {
    pricing: { keys: ['currency', 'vat', 'categories'], from: data => (isObject(data.krakonPricing) ? data.krakonPricing : {}), into: data => (isObject(data.krakonPricing) ? data.krakonPricing : (data.krakonPricing = {})) },
    lists: { keys: ['portalooTypes', 'equipmentCategories'], from: data => data, into: data => data },
  };
  const isEmpty = v => v == null || (Array.isArray(v) && !v.length);
  function readSettings(data) {
    return Object.entries(SETTINGS).map(([id, s]) => {
      const source = s.from(data), details = {};
      s.keys.forEach(k => { if (!isEmpty(source[k])) details[k] = source[k]; });
      return { id, details };
    }).filter(row => Object.keys(row.details).length);
  }
  function writeSettings(data, rows) {
    for (const [id, s] of Object.entries(SETTINGS)) {
      const row = rows.find(r => r.id === id && !r.deleted_at), source = s.from(data);
      if (!row && s.keys.every(k => isEmpty(source[k]))) continue;
      const target = s.into(data);
      s.keys.forEach(k => {
        if (row && row.details[k] !== undefined) target[k] = row.details[k];
        else if (Array.isArray(target[k])) target[k] = [];
        else delete target[k];
      });
    }
  }
  const NEEDS_CREW = new Set(['krakon_timesheets', 'krakon_shifts', 'krakon_expense_claims', 'krakon_rota_notes']);
  // Parents before children, because pay and private rows need their parent row.
  const TABLE_ORDER = Object.keys(FIELDS).flatMap(t => t === 'krakon_timesheets' ? [t, 'krakon_timesheet_pay'] : [t]);

  // The columns the app owns. Everything else (version, updated_at, user_id…)
  // is managed by the server.
  const COLUMNS = {};
  for (const t of Object.keys(FIELDS)) COLUMNS[t] = [...Object.values(FIELDS[t]).map(f => f[0]), 'details'];
  COLUMNS.krakon_timesheets.push('segments');
  COLUMNS.krakon_equipment.push('kind');
  COLUMNS.krakon_equipment_allocations.push('equipment_id');
  COLUMNS.krakon_timesheet_pay = ['rate_snapshot', 'segment_rates'];
  const KEYS = { krakon_crew_private: 'crew_id', krakon_crew_pay: 'crew_id', krakon_timesheet_pay: 'timesheet_id' };
  const keyColumn = table => KEYS[table] || 'id';
  const COLLECTIONS = [...HANDLED];

  function pack(table, record, omit) {
    const columns = {}, details = {};
    for (const [column] of Object.values(FIELDS[table])) columns[column] = null;
    for (const [key, value] of Object.entries(record)) {
      if (value === undefined || omit.includes(key)) continue;
      const field = has(FIELDS[table], key) ? FIELDS[table][key] : null;
      if (field && fits[field[1]](value)) columns[field[0]] = value;
      else details[key] = value;
    }
    return Object.assign(columns, { details });
  }
  function unpack(table, row) {
    const record = {};
    for (const [key, [column]] of Object.entries(FIELDS[table])) {
      // The database may return numeric columns as strings.
      if (row[column] != null) record[key] = ['amount', 'percent'].includes(FIELDS[table][key][1]) ? Number(row[column]) : row[column];
    }
    return Object.assign(record, row.details);
  }

  /* Returns { tables, problems, notMigrated }.
   * problems:    records that cannot be stored; the caller must not ignore them.
   * notMigrated: non-empty collections that have no table yet. */
  function toTables(data, businessId) {
    if (!businessId) throw new Error('A business id is required');
    const tables = {}, problems = [], seen = {};
    TABLE_ORDER.forEach(t => { tables[t] = []; });

    function add(table, collection, record, omit, extra) {
      const fail = reason => { problems.push({ collection, id: isObject(record) ? record.id : undefined, reason, record }); return false; };
      if (!isObject(record)) return fail('not a record');
      if (typeof record.id !== 'string' || !record.id || record.id.length > 200) return fail('missing or invalid id');
      seen[table] = seen[table] || new Set();
      if (seen[table].has(record.id)) return fail('duplicate id');
      const row = Object.assign({ business_id: businessId, id: record.id }, pack(table, record, ['id', ...omit]), extra);
      if (NEEDS_CREW.has(table) && !row.crew_id) return fail('no crew member');
      seen[table].add(record.id);
      tables[table].push(row);
      return true;
    }
    const list = name => {
      const value = getList(data, name);
      if (value == null || Array.isArray(value)) return value || [];
      problems.push({ collection: name, reason: 'not a list' });
      return [];
    };

    for (const [collection, table] of Object.entries(SIMPLE)) {
      list(collection).forEach(r => add(table, collection, r, [], table === 'krakon_expense_claims' && isObject(r) && !r.status ? { status: 'Pending' } : undefined));
    }
    readSettings(data).forEach(row => tables.krakon_app_settings.push(Object.assign({ business_id: businessId }, row)));

    for (const u of list('users')) {
      const ok = add('krakon_crew_members', 'users', u, ['wageSettings', 'personnel']);
      if (!ok) continue;
      const child = { business_id: businessId, crew_id: u.id };
      for (const [key, table] of [['personnel', 'krakon_crew_private'], ['wageSettings', 'krakon_crew_pay']]) {
        if (isObject(u[key])) tables[table].push(Object.assign({}, child, pack(table, u[key], [])));
        else if (u[key] != null) problems.push({ collection: 'users', id: u.id, reason: key + ' is not an object' });
      }
    }

    for (const h of list('hours')) {
      const segments = isObject(h) && Array.isArray(h.segments) ? h.segments : [];
      if (segments.some(s => !isObject(s))) { problems.push({ collection: 'hours', id: h.id, reason: 'invalid segment', record: h }); continue; }
      const extra = { segments: segments.map(s => { const copy = Object.assign({}, s); delete copy.rateSnapshot; return copy; }) };
      if (isObject(h) && !h.status) extra.status = 'Draft';
      if (!add('krakon_timesheets', 'hours', h, ['segments', 'rateSnapshot'], extra)) continue;
      const rates = [h.rateSnapshot, ...segments.map(s => s.rateSnapshot)];
      if (rates.some(r => r != null && !fits.amount(r))) problems.push({ collection: 'hours', id: h.id, reason: 'invalid pay rate' });
      const rate = r => (fits.amount(r) ? r : null);
      tables.krakon_timesheet_pay.push({ business_id: businessId, timesheet_id: h.id, rate_snapshot: rate(h.rateSnapshot), segment_rates: segments.map(s => rate(s.rateSnapshot)) });
    }

    const allocationIds = new Set();
    for (const [collection, kind] of Object.entries(EQUIPMENT)) {
      for (const item of list(collection)) {
        if (!add('krakon_equipment', collection, item, ['allocations'], { kind })) continue;
        (Array.isArray(item.allocations) ? item.allocations : []).forEach(a => {
          if (!isObject(a)) { problems.push({ collection, id: item.id, reason: 'invalid allocation' }); return; }
          // Older allocations have no id, so derive one that survives re-ordering.
          const base = typeof a.allocationId === 'string' && a.allocationId ? a.allocationId : [item.id, a.jobId, a.date].map(x => x || '-').join(':');
          let id = base;
          for (let n = 2; allocationIds.has(id); n++) id = base + '#' + n;
          allocationIds.add(id);
          tables.krakon_equipment_allocations.push(Object.assign({ business_id: businessId, id, equipment_id: item.id }, pack('krakon_equipment_allocations', a, ['allocationId'])));
        });
      }
    }

    const files = isObject(data.v51) ? [...(data.v51.documents || []), ...(data.v51.vehicleFiles || [])] : [];
    const partly = { v51: files.length > 0, krakonPricing: false, portalooTypes: false, equipmentCategories: false };
    const notMigrated = Object.keys(data).filter(k => k in partly ? partly[k] : !HANDLED.has(k) && data[k] != null &&
      (typeof data[k] !== 'object' || Object.keys(data[k]).length > 0));
    return { tables, problems, notMigrated };
  }

  /* Rebuilds the app's collections. Rows hidden by permissions are simply
   * absent, so a crew member may have no wageSettings. */
  function fromTables(tables) {
    const live = t => (tables[t] || []).filter(r => !r.deleted_at);
    const index = (t, key) => new Map(live(t).map(r => [r[key], r]));
    const record = (t, row) => Object.assign({ id: row.id }, unpack(t, row));
    const data = {};
    for (const [collection, table] of Object.entries(SIMPLE)) setList(data, collection, live(table).map(r => record(table, r)));

    const pay = index('krakon_crew_pay', 'crew_id'), personal = index('krakon_crew_private', 'crew_id');
    data.users = live('krakon_crew_members').map(r => {
      const u = record('krakon_crew_members', r);
      if (personal.has(r.id)) u.personnel = unpack('krakon_crew_private', personal.get(r.id));
      if (pay.has(r.id)) u.wageSettings = unpack('krakon_crew_pay', pay.get(r.id));
      return u;
    });

    const rates = index('krakon_timesheet_pay', 'timesheet_id');
    data.hours = live('krakon_timesheets').map(r => {
      const h = record('krakon_timesheets', r), p = rates.get(r.id);
      h.segments = (r.segments || []).map((s, i) => {
        const rate = p && p.segment_rates[i];
        return rate == null ? Object.assign({}, s) : Object.assign({}, s, { rateSnapshot: Number(rate) });
      });
      if (p && p.rate_snapshot != null) h.rateSnapshot = Number(p.rate_snapshot);
      return h;
    });

    const allocations = new Map();
    live('krakon_equipment_allocations').forEach(r => {
      if (!allocations.has(r.equipment_id)) allocations.set(r.equipment_id, []);
      // Give every allocation an id, so it keeps the same row on the next save.
      allocations.get(r.equipment_id).push(Object.assign({}, unpack('krakon_equipment_allocations', r), { allocationId: r.id }));
    });
    for (const [collection, kind] of Object.entries(EQUIPMENT)) {
      data[collection] = live('krakon_equipment').filter(r => r.kind === kind)
        .map(r => Object.assign(record('krakon_equipment', r), { allocations: allocations.get(r.id) || [] }));
    }
    writeSettings(data, live('krakon_app_settings'));
    return data;
  }

  return { getList, setList, writeSettings, toTables, fromTables, TABLE_ORDER, COLUMNS, COLLECTIONS, keyColumn };
});
