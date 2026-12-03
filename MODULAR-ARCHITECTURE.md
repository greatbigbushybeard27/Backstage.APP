# Backstage modular architecture

## First refactor pass

- The duplicated embedded crew-avatar payload has been removed from `index.html` and `app.js`.
- No bundled image assets are required by the stripped-back foundation. Crew identity uses text initials.
- Inline application scripts have been moved into ordered files under `js/legacy/`. The HTML loads them in their original order, preserving current behaviour while making the source tree easier to work on.
- `core/module-registry.js` defines the module catalogue and saved selections.
- `builder/module-loader.js` provides the lazy-loading mechanism for migrated modules.
- Each feature has a `manifest.json` describing its name and dependencies.

## Important migration rule

The current Jobs, Crew and other features still have shared dependencies in the legacy runtime. They are deliberately marked as `legacy` or `planned`; the first pass does not pretend they are independently switchable yet. The Builder must only hide/load a feature after its code, data access and navigation have been moved behind that module's boundary.

## Target structure

- `core/`: application shell, shared state, storage, navigation, theme and permissions.
- `builder/`: module selection, configuration and lazy loader.
- `modules/<feature>/`: independent feature code, styles, manifest and tests.
- `assets/`: images, icons and other static resources.
- `js/legacy/`: temporary compatibility layer, retired module by module.

## Migration order

1. Core shell and shared data contracts.
2. Jobs & Events.
3. Crew Management.
4. Timesheets & Pay.
5. Equipment & Stock and Vehicles.
6. Optional modules such as Van Hire, Portaloo Management, Route Planner and Marquee Builder.

A module being switched off must hide its navigation and UI without deleting its saved data. Dependencies are declared in the module manifests.

## Clean foundation pass

- Removed the Health & Safety document/video register, induction references and associated navigation.
- Removed the old Supabase-backed crew-document register from the active app.
- Removed obsolete script references and updated the service-worker cache version.
- The application remains a local-only legacy-compatible build; independent module migration is still future work.

- Backstage now uses its own `backstage_app_data_v1` browser storage key, so it does not reuse the Regency app's local inventory or records.
- The foundation has no active sign-in, Supabase or cloud-sync connection.
- Portaloo units start with generic Unit 1 / Unit 2 / Unit 3 labels and no preloaded model inventory.


## Commercial model and subscription architecture

The confirmed product model is modular: Backstage Core includes Jobs & Events, Crew Management and Equipment & Stock. Dry Hire is included with Equipment and uses the shared equipment availability ledger. Portaloo Operations and Van Hire are optional paid modules. Crew, driver and casual users should have generous/free operational access; pricing should not meter every worker.

The module registry entry for Dry Hire is planned at `dryHire`, with dependencies on Jobs and Equipment. Its manifest lives at `modules/dry-hire/manifest.json`.

The current module selection in localStorage is only a development/runtime selection. It is not a commercial entitlement or security boundary. The current foundation remains local-only with no active sign-in, cloud sync or billing. Before launch, add tenant-scoped data ownership, authentication/membership, server-side entitlements, verified billing webhooks, database row-level security and audit logs.

See [COMMERCIAL-AND-SUBSCRIPTION-ROADMAP.md](COMMERCIAL-AND-SUBSCRIPTION-ROADMAP.md) for proposed GBP price hypotheses, subscription architecture, Dry Hire workflow, data model, phases and launch acceptance criteria.


## Shared equipment allocation foundation

The legacy-compatible allocation functions now resolve event jobs, legacy jobs, Portaloo bookings and Dry Hire bookings against one shared availability calculation. New code can use `window.BackstageAllocationEngine` for inventory, date-range availability, reserve, release and allocation inspection. The supported stock collections include general equipment, Portaloo equipment, furniture, power, PA chillers and marquee equipment.

Dry Hire bookings are initialized as an empty array for existing local data. Allocation dates follow the current source booking dates, and released/returned/cancelled allocations no longer consume stock. This remains a local compatibility implementation; production multi-user reservations must become atomic server-side transactions.

See [core/EQUIPMENT-ALLOCATION-ENGINE.md](core/EQUIPMENT-ALLOCATION-ENGINE.md) and run `node tests/equipment-allocation-engine.test.js` for the focused test scenarios.
