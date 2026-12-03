// Run with: node tests/equipment-allocation-engine.test.js
// This extracts the allocation engine from the legacy runtime and tests it with isolated fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('js/legacy/03-main-application.js', 'utf8');
const start = source.indexOf('function allocationEvent(a)');
const end = source.indexOf('normalizeStockInventory();data.portalooJobs', start);
assert.ok(start >= 0 && end > start, 'allocation engine block must exist');
const build = new Function('data', 'window', 'makeId', source.slice(start, end) + `
  return window.BackstageAllocationEngine;
`);
let sequence = 0;
function fixture() {
  const data = {
    items: [{ id: 'speaker-1', name: 'Speaker', totalQty: 1, allocations: [] }],
    events: [{ id: 'event-1', date: '2026-12-12', endDate: '2026-12-14', status: 'Booked' }],
    jobs: [],
    portalooJobs: [],
    dryHireBookings: [
      { id: 'dry-1', startDate: '2026-12-10', endDate: '2026-12-12', status: 'Booked' },
      { id: 'dry-2', startDate: '2026-12-15', endDate: '2026-12-16', status: 'Booked' }
    ],
    portalooEquipment: [], furnitureProps: [], powerEquipment: [],
    paChillersEquipment: [], marqueeEquipment: []
  };
  return { data, engine: build(data, {}, () => 'alloc-' + (++sequence)) };
}

{
  const { engine } = fixture();
  assert.equal(engine.reserve('speaker-1', 'dry-1', 1), true, 'first booking reserves stock');
  assert.equal(engine.reserve('speaker-1', 'event-1', 1), false, 'overlapping event is blocked');
}
{
  const { engine } = fixture();
  assert.equal(engine.reserve('speaker-1', 'dry-1', 1), true);
  assert.equal(engine.reserve('speaker-1', 'dry-2', 1), true, 'non-overlapping booking can use the same unit');
}
{
  const { data, engine } = fixture();
  assert.equal(engine.reserve('speaker-1', 'dry-1', 1), true);
  data.dryHireBookings[0].startDate = '2026-12-20';
  data.dryHireBookings[0].endDate = '2026-12-22';
  assert.equal(engine.availability('speaker-1', '2026-12-10', '2026-12-12'), 1, 'allocation follows edited source dates');
  assert.equal(engine.availability('speaker-1', '2026-12-20', '2026-12-22'), 0);
}
{
  const { engine } = fixture();
  assert.equal(engine.reserve('speaker-1', 'dry-1', 1), true);
  assert.equal(engine.release('speaker-1', 'dry-1', 1), true);
  assert.equal(engine.availability('speaker-1', '2026-12-10', '2026-12-12'), 1, 'released stock is available again');
}
{
  const { engine } = fixture();
  assert.equal(engine.reserve('speaker-1', 'dry-1', 1), true);
  assert.equal(engine.reserve('speaker-1', 'dry-2', 1), true);
  assert.equal(engine.availability('speaker-1', '2026-12-15', '2026-12-16'), 0, 'other booking remains reserved');
}
console.log('Equipment allocation engine tests passed (5 scenarios).');
