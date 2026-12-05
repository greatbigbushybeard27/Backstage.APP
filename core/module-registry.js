/* Backstage modular runtime foundation.
 * Feature modules are migrated incrementally. Legacy features remain enabled until their
 * dependencies and data contracts have been moved into independent modules.
 */
(function (global) {
  'use strict';
  const STORAGE_KEY = 'backstage_enabled_modules_v1';
  const definitions = {
    jobs:       { id: 'jobs',       name: 'Jobs & Events',       group: 'operations', status: 'legacy', description: 'Create and manage event jobs.' },
    crew:       { id: 'crew',       name: 'Crew Management',    group: 'people',     status: 'legacy', description: 'Crew profiles, scheduling and availability.' },
    timesheets: { id: 'timesheets',name: 'Timesheets & Pay',   group: 'people',     status: 'legacy', description: 'Hours, pay rates and timesheet exports.' },
    equipment:  { id: 'equipment', name: 'Equipment & Stock',  group: 'operations', status: 'planned',description: 'Track equipment, stock and allocations.' },
    dryHire:    { id: 'dryHire',    name: 'Dry Hire',            group: 'operations', status: 'active',description: 'Customer collection and return bookings using shared equipment stock.' },
    pricing:    { id: 'pricing',    name: 'Pricing & Rate Cards', group: 'finance',     status: 'active',description: 'Central equipment, labour, service rates and VAT settings.' },
    invoicing:  { id: 'invoicing',  name: 'Invoicing',            group: 'finance',     status: 'planned',description: 'Quotes, invoices, payment tracking and tax snapshots.' },
    vehicles:   { id: 'vehicles',  name: 'Vehicle Management', group: 'transport',  status: 'planned',description: 'Manage fleet vehicles and assignments.' },
    vanHire:    { id: 'vanHire',   name: 'Van Hire',           group: 'transport',  status: 'planned',description: 'Manage vehicle hire bookings and agreements.' },
    portaloos:  { id: 'portaloos', name: 'Portaloo Management',group: 'operations', status: 'planned',description: 'Manage toilet hire and servicing.' },
    routes:     { id: 'routes',    name: 'Route Planner',      group: 'transport',  status: 'planned',description: 'Plan and optimise delivery routes.' },
    documents:  { id: 'documents', name: 'Documents',          group: 'admin',      status: 'planned',description: 'Store and manage operational documents.' },
    marquee:    { id: 'marquee',   name: 'Marquee Builder',    group: 'tools',      status: 'planned',description: 'Build marquee layouts and equipment lists.' }
  };
  function readSelection() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (_) {}
    // Until legacy features have been migrated, preserve today's complete app experience.
    return Object.fromEntries(Object.keys(definitions).map(id => [id, true]));
  }
  let selected = readSelection();
  const listeners = new Set();
  function snapshot() { return { ...selected }; }
  function notify() { const state = snapshot(); listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } }); }
  const api = {
    version: 1,
    list() { return Object.values(definitions).map(item => ({ ...item, enabled: selected[item.id] !== false })); },
    isEnabled(id) { return !!definitions[id] && selected[id] !== false; },
    selection: snapshot,
    subscribe(fn) { if (typeof fn !== 'function') return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
    setEnabled(id, enabled) {
      if (!definitions[id]) throw new Error(`Unknown Backstage module: ${id}`);
      selected = { ...selected, [id]: !!enabled };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
      notify();
    },
    // Reserved for the module loader as features are migrated out of the legacy runtime.
    definitions
  };
  global.BackstageModules = api;
})(window);
