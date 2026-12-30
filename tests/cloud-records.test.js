// Run with: node tests/cloud-records.test.js
const assert = require('node:assert/strict');
const { toTables, fromTables } = require('../core/cloud-records.js');
const BIZ = '00000000-0000-0000-0000-000000000001';

const data = {
  customers: [{ id: 'cust_1', name: 'Acme', type: 'organisation', contacts: [{ id: 'c1', name: 'Jo' }] }],
  events: [{ id: 'event-1', displayRef: 'EV-001', name: 'Wedding', date: '2027-03-01', onsiteDate: '', endDate: '2027-02-31', status: 'Open', userIds: ['user-1'], vanIds: [], avJobId: 'job-1', sections: { av: [{ name: 'PA', qty: 2 }] } }],
  jobs: [{ id: 'job-1', name: 'Wedding', date: '2027-03-01', photo: '' }],
  users: [
    { id: 'user-1', name: 'Sam', role: 'crew', wageSettings: { standardRate: 15, enhanced1Rate: 0, taxPercent: 20, socialSecurityNumber: 'SSN-SECRET' }, personnel: { dateOfBirth: '1990-01-01' } },
    { id: 'user-2', name: 'Lee', role: 'driver' },
  ],
  hours: [{ id: 'hours-1', userId: 'user-1', date: '2027-03-01', start: '08:00', finish: '18:00', minutes: 600, rateType: 'standard', rateSnapshot: 15, status: 'Submitted', jobs: ['event-1'],
    segments: [{ start: '08:00', finish: '16:00', minutes: 480, rateType: 'standard', rateSnapshot: 15 }, { start: '16:00', finish: '18:00', minutes: 120, rateType: 'enhanced1', rateSnapshot: 22.5 }] }],
  staffCalendar: [{ id: 'sc_1', userId: 'user-1', kind: 'Unavailable', startDate: '2027-01-01', endDate: '2027-01-02', note: '' }],
  staffRequests: [{ id: 'req_1', title: 'Riggers', startDate: '2027-03-01', endDate: '2027-03-01', applications: [] }],
  tasks: [{ id: 'task-1', title: 'Pick', due: '', status: 'Open' }],
  vans: [{ id: 'van-1', name: 'Sprinter', registration: 'AB12', frontTyrePressurePsi: 50 }],
  items: [{ id: 'item-1', name: 'Speaker', totalQty: 4, jobId: null, allocations: [{ allocationId: 'alloc-1', jobId: 'event-1', qty: 2, date: '2027-03-01' }] }],
  portalooEquipment: [{ id: 'wc-1', name: 'Loo', totalQty: '3', allocations: [] }],
  portalooJobs: [{ id: 'pj-1', name: 'Seafront', startDate: '2027-03-01', endDate: '', vehicleIds: ['van-1'], unit1: 2, customer: { name: 'Jo' } }],
  marqueeJobs: [{ id: 'mj-1', name: 'Marquee', date: '2027-03-01', size: '6x9' }],
  dryHireBookings: [{ id: 'dh-1', customerName: 'Kim', collectionDate: '2027-03-01', hireCharge: 40, lines: [{ itemId: 'item-1', qty: 1 }] }],
  v51: { hireVehicles: [{ id: 'hire-1', vanId: 'van-1', customer: 'Kim', start: '2027-03-01', end: '2027-03-02', area: 'Local' }] },
  vehicleMaintenance: [{ id: 'vm-1', vehicleId: 'van-1', type: 'Tyres', cost: 80 }],
  vehicleDefects: [{ id: 'vd-1', vehicleId: 'van-1', priority: 'Low', status: 'Open', description: 'Scratch' }],
  expenseClaims: [{ id: 'claim-1', ownerId: 'user-1', amount: 12.5, currency: 'GBP', status: 'Pending', receipt: { localData: 'data:x' } }],
  staffCalendarNotes: [{ id: 'scn_1', userId: 'user-1', date: '2027-03-01', text: 'Dentist' }],
  krakonPricing: { currency: 'GBP', vat: { enabled: false, reducedRate: 5 }, categories: ['Labour'], rates: [{ id: 'rate-1', name: 'PA', dayRate: 50, active: true }] },
  portalooTypes: ['Standard'], equipmentCategories: [{ id: 'eqcat-1', name: 'Audio' }],
  furnitureProps: [], powerEquipment: [], paChillersEquipment: [], marqueeEquipment: [], handlingEquipment: [],
};
const original = JSON.stringify(data);
const { tables, problems, notMigrated } = toTables(data, BIZ);

// Nothing is lost, including through JSON, and the source is not modified.
assert.deepEqual(problems, []);
assert.deepEqual(notMigrated, []);
assert.deepEqual(fromTables(JSON.parse(JSON.stringify(tables))), JSON.parse(original));
assert.equal(JSON.stringify(data), original);

// Invalid dates never reach a date column.
assert.equal(tables.krakon_jobs[0].onsite_date, null);
assert.equal(tables.krakon_jobs[0].end_date, null);

// Pay and private details appear only in the restricted tables.
const open = JSON.stringify(Object.entries(tables).filter(([t]) => !['krakon_crew_pay', 'krakon_crew_private', 'krakon_timesheet_pay'].includes(t)));
for (const secret of ['SSN-SECRET', 'rateSnapshot', 'standardRate', '1990-01-01', '22.5']) assert.ok(!open.includes(secret), secret + ' leaked');

// A viewer without pay access still gets a usable record.
const limited = fromTables({ ...tables, krakon_crew_pay: [], krakon_crew_private: [], krakon_timesheet_pay: [] });
assert.equal(limited.users[0].wageSettings, undefined);
assert.equal(limited.hours[0].segments[1].rateSnapshot, undefined);
assert.equal(limited.hours[0].minutes, 600);

// Older allocations without ids get distinct ids that stay stable afterwards.
const legacy = { items: [{ id: 'i', allocations: [{ jobId: 'e', qty: 1, date: '' }, { jobId: 'e', qty: 1, date: '' }] }] };
const first = toTables(legacy, BIZ).tables;
const ids = t => t.krakon_equipment_allocations.map(r => r.id);
assert.equal(new Set(ids(first)).size, 2);
const reloaded = fromTables(first); reloaded.items[0].allocations.shift();
assert.deepEqual(ids(toTables(reloaded, BIZ).tables), [ids(first)[1]]);

// Records that cannot be stored are reported, never dropped silently.
const bad = toTables({ users: [{ name: 'No id' }], hours: [{ id: 'h' }], events: [{ id: 'x' }, { id: 'x' }], items: [{ id: 'same' }], furnitureProps: [{ id: 'same' }], history: [{ action: 'x' }], v51: { documents: [{ id: 'd' }] } }, BIZ);
assert.deepEqual(bad.problems.map(p => p.collection + ': ' + p.reason).sort(),
  ['events: duplicate id', 'furnitureProps: duplicate id', 'hours: no crew member', 'users: missing or invalid id']);
assert.deepEqual(bad.notMigrated, ['history', 'v51']);

// Deleted rows stay deleted.
assert.equal(fromTables({ krakon_jobs: [{ id: 'gone', details: {}, deleted_at: '2027-01-01' }] }).events.length, 0);

// Load the converter's output into the real schema when asked (see supabase/tests/run.sh).
if (process.argv[2] === '--sql') {
  for (const [table, rows] of Object.entries(tables)) for (const row of rows) {
    const cols = Object.keys(row).join(',');
    const key = { krakon_timesheet_pay: 'business_id,timesheet_id' }[table];
    const upsert = key ? ` on conflict (${key}) do update set rate_snapshot=excluded.rate_snapshot,segment_rates=excluded.segment_rates` : '';
    const json = JSON.stringify({ ...row, business_id: process.argv[3] }).replace(/'/g, "''");
    console.log(`insert into ${table} (${cols}) select ${cols} from jsonb_populate_record(null::${table}, '${json}')${upsert};`);
  }
} else console.log('Cloud record conversion tests passed');
