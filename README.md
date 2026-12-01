# Backstage

Development copy based on the latest Regency Events Backstage application.

- Runs in local demo mode without sign-in.
- Uses a separate local-storage namespace: `backstage_demo_v1`.
- No Regency Supabase project is configured or contacted.
- H&S navigation and dedicated induction/migration files are excluded from this build.
- Equipment and stock data start empty. Add your own demo inventory as needed.

The large application shell is split into `backstage-core-01.txt` through `backstage-core-19.txt` to keep GitHub uploads within size limits. The root `index.html` assembles these files in the browser.
