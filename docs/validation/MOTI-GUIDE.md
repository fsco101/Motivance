# Moti's guide: what was checked

Date: 2026-12-16. Branch `develop`, uncommitted at the time of the checks. Design: [the spec](../superpowers/specs/2026-12-16-moti-guide-design.md) and [WEB-DESIGN.md](../architecture/WEB-DESIGN.md#motis-guide).

A help chat on the web and on Android, for every signed-in role except the administrator. It uses no AI service and makes no request.

## Results

| Check | Result |
| --- | --- |
| `scripts/check_guide.py` | Passed: 66 answers in both languages, 85 shared questions, every page and quoted button name exists in its app, no network or AI reference in the guide's code |
| `scripts/test_check_guide.py` | Passed: each kind of mistake is caught |
| Web lint, typecheck and production build | Passed |
| Web unit tests | 566 passed, 89 of them the guide's |
| Web browser tests that need no database | 121 passed, including the guide's 14 and the accessibility checks on every gallery page; 1 skipped. `schedule.spec.ts` (9 tests) could not run, because it needs the local database |
| Android build and lint | Passed |
| Android unit tests | app 403 (1 skipped), `core:domain` 138, `core:assessment` 56; none failed |
| Android device tests, Pixel 6 emulator | 205 of 207 passed. The two failures are below. The guide's own 4 pass; the one for the button and the sheet was added and run after the full run |
| `check_resources.py`, `check_module_boundaries.py`, `check_admin_parity.py` | Passed |

## Failures that were there before

- `AdministrationScreenTest.overviewSurfacesAttentionItemsAndOpensTheirSection` and `CameraLifecycleTest` fail on this emulator. Both fail the same way on the build of 2026-12-06, which has no guide.
- `check_web_bundle.py` fails: the first download is 347 KB compressed and the budget is 300 KB. The last commit is already 343 KB. The guide adds 4 KB to it; the chat and its answers (17 KB) load only when someone opens them.

## Not checked

- Browser tests that need the local database, `schedule.spec.ts` among them: Docker was not running.
- The guide inside a signed-in account, on either app. The web was checked in the design gallery, which uses the real workspace frame. Android was checked as separate screens on the emulator.
- A real phone, a screen reader, the Filipino wording and the health wording. These are in the [checklist](POST-IMPLEMENTATION-CHECKLIST.md).
