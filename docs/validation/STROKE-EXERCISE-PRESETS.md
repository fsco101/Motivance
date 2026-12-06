# Built-in mild-stroke exercises: the neck

Date: 2026-12-06. Local engineering evidence only. No therapist, patient, physical-camera or physical-device check was executed, and no suggested value is clinically validated; those checks are listed in `POST-IMPLEMENTATION-CHECKLIST.md`.

Design: [stroke exercise presets](../superpowers/specs/2026-12-06-stroke-exercise-presets-design.md). That design lists 19 presets (03 to 21). The owner asked to implement the head exercises first, so this change ships the neck joint and presets 20 and 21. Presets 03 to 19 are deferred to a later migration.

## What was added

- **A neck joint.** The camera measures the neck at the shoulder: the angle between the trunk line (hip to shoulder) and the shoulder-to-ear line. Landmarks: left 23, 11, 7; right 24, 12, 8. It reads 0° when the ear is straight above the shoulder along the trunk. Therapists cannot pick the neck for their own exercises or as a skeleton focus; it is for built-in exercises only.
- **Built-in joint-angle exercises.** They use the same `joint-angle-v1` algorithm as custom exercises but have no owner, so every therapist can prescribe them. Both apps now treat "custom" as "has an owner", so built-in ones appear under Standard exercises.
- **Suggested starting targets.** Choosing a built-in exercise for a new plan fills in its suggested range, repetitions, hold, lean limit and cycle times, and says so. Editing a saved plan keeps its saved values. A suggestion the server would refuse is ignored.
- **Limited reading.** An exercise the camera reads less reliably says so on its tile, in the review card, and in the web's standard exercise list.
- **Filipino names.** A built-in exercise carries `name_fil`, shown when the app is in Filipino. The guide character still reads the English name for posture.
- **A guide that moves the head.** The animated guide bends the head forward side-on, and tilts it facing the camera. The camera view comes from the exercise's `camera_view`, honoured for the shoulder and neck only. The view and the Filipino name are shown only and never uploaded.

## The two exercises

| # | Name | Filipino | View | Low | High | Reps | Hold | Lean | Cycle | Reading |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 20 | Seated chin to chest | Baba papunta sa dibdib, nakaupo | side | 15° | 30° | 5 | 2 s | 15° | 1 to 30 s | limited |
| 21 | Seated neck side tilt | Pagkiling ng ulo sa gilid, nakaupo | front | 35° | 50° | 5 | 2 s | 15° | 1 to 30 s | limited |

For the side tilt, the prescribed side is the side of the neck that stretches: the head tilts toward the other shoulder, which makes the measured angle larger. Facing the camera, an upright neck already reads about 30°, because the ear sits inside the shoulder; the guide treats 30° as upright.

Not included, because one camera cannot read them reliably: neck rotation, chin tucks and looking up (see the design's excluded list).

## Access rules

Migration `202612060001_stroke_exercise_presets.sql` changes one check in `publish_prescription`: a `joint-angle-v1` exercise can be prescribed if the caller owns it and it names a limb joint, or if it has no owner and names a limb joint or the neck. A therapist still cannot create a neck exercise, or prescribe an owned row that names the neck. `ingest_session` is unchanged.

## Deployment order

Apply the migration before releasing this app version. Older apps do not know the neck: their exercise lists drop the two neck exercises, and a patient on an older version does not receive a neck assignment until they update. The migration was applied to the local stack only. No hosted environment was changed.

## Evidence

| Check | Result |
| --- | --- |
| `supabase test db`, including the new `stroke_presets.test.sql` (8 checks) | All 12 SQL test files passed. |
| `scripts/verify_backend_migrations.py` | Fresh replay, catalogue seed and 18 SQL tests passed; main local data preserved. |
| `scripts/test_custom_exercises.py`, `scripts/test_bilateral_sets.py` | 34 and 19 checks passed. The live Android test inside the first was skipped: no emulator attached. |
| Shared assessment cases (`generate_assessment_cases.py --check`, Kotlin `SharedCasesTest`, web assessment tests) | Up to date. Both engines give the same answers, including the new neck cases and `preset-20` and `preset-21`, each counting one clean repetition at its own suggested targets (`presetCasesCountOneRepetition`). |
| Android `:app:assembleDebug :app:lintDebug :app:testDebugUnitTest :core:assessment:test :core:domain:test` | Passed. The JVM test reports hold 680 results: 0 failures, 0 errors, 1 skipped. |
| Android `:app:assembleDebugAndroidTest` | Compiled, including the new `SuggestedTargetsEditorTest`. **Not run**: no emulator or phone was attached. |
| Web `npm run typecheck`, `npm run lint`, `npm test` | Passed: 473 unit tests in 44 files. |
| Web `npm run test:contract`, against the local backend | 257 passed, 3 skipped. |
| Web browser test `suggested-targets.spec.ts`, design gallery | 2 passed: choosing the chin-to-chest preset fills 15°, 30°, a 2 s hold and a 15° lean and shows both notes; another exercise clears the note; the standard list shows the limited-reading note. |
| Web browser tests `design.spec.ts` and `layout.spec.ts`, design gallery with the preset added | 98 passed, 1 skipped. |
| `scripts/check_admin_parity.py` | Passed. No administrator feature was added. |

Screens, with gallery fixture data: [assign form with a preset chosen](stroke-presets/web-assign-neck-preset.png), [neck guides at rest](stroke-presets/web-neck-guides-rest.png), [neck guides held](stroke-presets/web-neck-guides-held.png).
