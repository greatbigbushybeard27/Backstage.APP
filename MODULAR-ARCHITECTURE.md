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
