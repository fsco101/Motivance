# Mild-Stroke Exercise Presets and Neck Joint Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 19 built-in mild-stroke exercises with suggested starting targets that pre-fill the assign form on web and Android, plus a NECK joint so two head exercises can be measured and demonstrated.

**Architecture:** The presets are owner-less `joint-angle-v1` exercise rows seeded by one migration; their `definition` JSON carries `suggested`, `camera_view`, `guide_backward`, `reading` and `name_fil`. Both clients decode those fields; the assign forms apply `suggested` on new assignments; the guide rig uses `camera_view`/`guide_backward`. NECK is a seventh measured joint (hip → shoulder → ear) added identically to both engines and pinned by the shared assessment cases.

**Tech Stack:** Supabase Postgres + pgTAP; Kotlin (Compose, JVM unit tests); TypeScript/React (Vitest); Python case generator.

**Spec:** `docs/superpowers/specs/2026-12-06-stroke-exercise-presets-design.md` (read it first; the catalogue table there is authoritative).

## Global Constraints

- Nothing is presented as clinically validated: every preset has `validation_status: "development"`.
- Web and Android must give identical counts: any engine change goes through `shared/assessment` (Kotlin writes `expected.txt`, web must match).
- NECK is a measured joint only for owner-less (built-in) exercises. `create_custom_exercise` and the `focus_joint` lists stay `SHOULDER, ELBOW, WRIST, HIP, KNEE, ANKLE`. The custom-exercise joint picker and the focus picker show those six only.
- Uploaded session rules are unchanged: new display-only rule fields (`guideView`, `guideBackward`, Android `exerciseNameFil`) are never in the upload payload on either app.
- Editing an existing assignment never re-applies suggested values.
- Strings ship in English and Filipino on both apps (`android/app/src/main/res/values{,-fil}/strings.xml`, `web/src/locales/*.{en,fil}.json`).
- GitHub Actions cannot run: run every check locally. Push only to `develop`, and only when the owner asks.
- Do not `db reset` the local database (it holds owner accounts). Use `migration up`.
- Browser suites: if a run crashes from memory, rerun the cut-off files with `--workers=1`.
- Hosted Supabase is not changed.

## Review Focus

1. **Re-selecting the same exercise while editing** an existing assignment must keep the therapist's saved values. Test: Task 5 `keepsSavedValuesWhenEditing` / `keeps saved values when editing`.
2. **A malformed `suggested` block** (string numbers, `high <= low + 10`, missing keys, negative hold) must be ignored, not crash or half-apply. Test: Task 4 `ignoresInvalidSuggestion` / `ignores an invalid suggestion`.
3. **A therapist's own exercise naming NECK** must still be refused, both by `create_custom_exercise` and by `publish_prescription` for a hand-made owned row. Test: Task 3 pgTAP lines 6–7.
4. **The Android upload payload** must not carry `guideView`, `guideBackward` or `exerciseNameFil`, or web and Android payloads diverge. Test: Task 2 `uploadRulesDropDisplayFields`.
5. **Presets must not be treated as the therapist's own**: no Remove button, not listed under "My exercises", admin shows them as standard. Test: Task 4 `builtInJointAngleIsNotCustom` / `a built-in joint-angle exercise is not custom`.

---

### Task 1: NECK joint in both engines and the shared cases

**Files:**
- Modify: `web/src/features/exercise/assessment/domain.ts:10-28`
- Modify: `android/core/domain/src/main/kotlin/com/motivance/domain/Exercise.kt:11-16`
- Modify: `scripts/generate_assessment_cases.py:35-49,111-116`; regenerate `shared/assessment/cases.txt`, `shared/assessment/expected.txt`
- Modify: `web/src/data/catalogue.ts:1-2`, `web/src/data/patient.ts:21`, `web/src/features/therapist/AssignmentEditorView.tsx:115`, `web/src/features/therapist/CustomExerciseForm.tsx:46`
- Modify: `android/app/src/main/java/com/motivance/designsystem/BodyJointLabels.kt`, `android/app/src/main/java/com/motivance/feature/rehabilitation/ConnectedScreens.kt:377`, `android/app/src/main/java/com/motivance/feature/rehabilitation/CustomExerciseForm.kt:36`
- Strings: Android `skeleton_neck` (EN "Neck", FIL "Leeg"); web `joints.NECK` in every locale file that has `joints.ANKLE`
- Test: `android/core/assessment/src/test/kotlin/CustomJointMeasurementTest.kt`, `web/src/features/exercise/assessment/sharedCases.test.ts` (existing, must pass with new cases), `web/src/data/catalogue.test.ts`, `web/src/features/exercise/session/session.test.ts:96`

**Interfaces:**
- Produces (web): `BodyJoint` includes `'NECK'`; `BODY_JOINTS` = 7 joints (validation); `catalogue.ts` exports `JOINTS` (7, for decoding) and `LIMB_JOINTS` (6, for pickers).
- Produces (Android): `BodyJoint.NECK(7, listOf(23,11,7))`, `straightIsZero=true`; `BodyJoint.LIMBS: List<BodyJoint>` (companion, the six limb joints).

- [ ] **Step 1: Add neck scenarios to the generator.** In `chain_points` add `NECK`: `{11: (.5, .4), 23: (.5, .8), 7: (.5 + s * .15, .4 - c * .15)}` (0° = ear straight up the trunk line). Add `"NECK"` to the custom joint tuple on line 112. Run `python scripts/generate_assessment_cases.py`. Expected: `wrote …cases.txt`, with `neck-left-custom` and `neck-right-custom` cases.
- [ ] **Step 2: Run the Kotlin shared cases to see them fail.** `cd android; $env:UPDATE_SHARED_CASES='1'; .\gradlew.bat :core:assessment:test`. Expected: FAIL, `No enum constant … BodyJoint.NECK`.
- [ ] **Step 3: Add NECK to Android.** `NECK(7,listOf(23,11,7))` in `BodyJoint`; `companion object { val LIMBS=listOf(SHOULDER,ELBOW,WRIST,HIP,KNEE,ANKLE) }`. Add `BodyJoint.NECK -> R.string.skeleton_neck` to `label()`; `zeroHint()` keeps `custom_zero_straight` for NECK. Switch the focus picker (`ConnectedScreens.kt:377`) and `CustomExerciseForm.kt:36` from `BodyJoint.entries` to `BodyJoint.LIMBS`. Fix any other exhaustive `when(joint)` the compiler flags; in `ExerciseGuide.kt` (domain) add only `BodyJoint.NECK -> 0.0..70.0` to `anatomical` and `BodyJoint.NECK -> 10.0 to 30.0` to `typical`, plus a placeholder `BodyJoint.NECK -> {pivot=shoulders; reach=head}` in `side()` (the relaxed pose, head unmoved; Task 2 replaces it) so the guide tests keep passing.
- [ ] **Step 4: Regenerate expected answers.** Same command as Step 2. Expected: PASS and `shared/assessment/expected.txt` rewritten with the neck cases each counting 2 completed reps (one `cycle()`, one `cycle(60)` incomplete) like the other joints.
- [ ] **Step 5: Extend `CustomJointMeasurementTest`.** Its loops already cover `BodyJoint.entries`; add the neck geometry to its landmark builder (same shape as the generator) so `neck` measures the angle and counts a repetition on both sides. Run `.\gradlew.bat :core:assessment:test :core:domain:test`. Expected: PASS.
- [ ] **Step 6: Add NECK to the web.** `domain.ts`: `BodyJoint` adds `'NECK'`, `BODY_JOINTS` adds `'NECK'`, `JOINTS.NECK = { point: 7, chain: [23, 11, 7], straightIsZero: true }`. `catalogue.ts`: `Joint` adds `'NECK'`; `JOINTS` 7 entries; new `export const LIMB_JOINTS: readonly Joint[]` with the six. `patient.ts:21` adds `'NECK'`. Pickers in `AssignmentEditorView.tsx:115` and `CustomExerciseForm.tsx:46` use `LIMB_JOINTS`. `rig.ts`: add NECK to `ANATOMICAL` `[0, 70]` and `TYPICAL` `[10, 30]`; in `side()` add the same placeholder `case 'NECK'` (relaxed pose, `pivot = shoulders`, `reach = head`; compute `head` before the switch).
- [ ] **Step 7: Update the web tests that asserted NECK is unknown.** `catalogue.test.ts:37` and `session.test.ts:96` use `NECK` as the invalid joint: change them to `'NOSE'`. Add to `catalogue.test.ts`:

```ts
it('decodes a built-in neck exercise', () => {
  const [neck] = decodeCatalogue([{ id: 'n', version: 1, algorithm_key: 'joint-angle-v1', definition: { ...knee, measured_joint: 'NECK' }, exercises: { id: 'e9', owner_id: null } }], 'therapist')
  expect(neck?.joint).toBe('NECK')
})
```

- [ ] **Step 8: Run the web engine, data and guide tests.** `cd web; npx vitest run --project unit src/features/exercise src/data`. Expected: PASS (shared cases match Kotlin, including neck; the guide tests iterate `BODY_JOINTS` and draw the placeholder neck).
- [ ] **Step 9: Commit.** `git add` the files above and `shared/assessment`; message `feat: the camera measures the neck (hip, shoulder, ear) on web and Android`.

---

### Task 2: Guide views, direction and neck in the rig; display-only rule fields

**Files:**
- Modify: `web/src/features/exercise/assessment/domain.ts` (`ExerciseRules`, `createRules`)
- Modify: `web/src/features/exercise/guide/rig.ts`, `web/src/features/exercise/guide/draw.ts`
- Modify: `web/src/features/exercise/session/rules.ts`, `web/src/data/patient.ts`, `web/src/features/patient/PatientExercisesView.tsx:19`
- Modify: `android/core/domain/src/main/kotlin/com/motivance/domain/Exercise.kt` (`ExerciseRules`), `android/core/domain/src/main/kotlin/com/motivance/domain/ExerciseGuide.kt`
- Modify: `android/app/src/main/java/com/motivance/feature/exercise/ExerciseGuide.kt` (drawing), `android/app/src/main/java/com/motivance/data/local/ExerciseJson.kt`, `android/app/src/main/java/com/motivance/data/local/SessionStore.kt:36`, `android/app/src/main/java/com/motivance/data/remote/PrescriptionCache.kt`, `android/app/src/main/java/com/motivance/designsystem/BodyJointLabels.kt` (`displayName`)
- Test: `web/src/features/exercise/guide/rig.test.ts`, `draw.test.ts`, `web/src/features/exercise/session/session.test.ts`, `web/src/data/patient.test.ts`; `android/core/domain/src/test/kotlin/com/motivance/domain/ExerciseGuideTest.kt`; new `android/app/src/test/java/com/motivance/data/local/ExerciseJsonTest.kt` (or the existing one if present)

**Interfaces:**
- Consumes: Task 1 `BodyJoint` with NECK.
- Produces (web): `ExerciseRules.guideView: GuideView | null` (default null), `ExerciseRules.guideBackward: boolean` (default false); `GuideView` moves to `domain.ts` and `rig.ts` re-exports it. `guideMotion(joint, side?, name?, low?, high?, view?: GuideView | null, backward?: boolean): GuideMotion`; `GuideMotion` gains `backward: boolean`; `GuidePose` gains `headTilt: number` (degrees). `MyExercise` gains `guideName: string`, `guideView: GuideView | null`, `guideBackward: boolean`; `name` becomes `name_fil` when language is `fil` and it is non-blank.
- Produces (Android): `ExerciseRules.guideView: GuideView? = null`, `guideBackward: Boolean = false`, `exerciseNameFil: String? = null` (all appended last); `guideMotion(joint, side, name, low, high, view: GuideView? = null, backward: Boolean = false)`; `GuideMotion.backward`; `GuidePose.headTilt: Double`; `ExerciseJson.uploadRules(rulesJson: String): JSONObject`.
- Definition parsing (both): `camera_view` `"front"` → `FRONT`, `"side"` → `SIDE`, anything else → null; `guide_backward === true` → true.

- [ ] **Step 1: Write the failing rig tests (web, then the same in `ExerciseGuideTest.kt`).**

```ts
it('shows a side-on shoulder raising forward, or backward when asked', () => {
  const forward = posed(guideMotion('SHOULDER', 'LEFT', null, 20, 90, 'SIDE'), 90)
  expect(forward.view).toBe('SIDE')
  expect(Math.abs(forward.nearArm.middle.y - forward.nearArm.root.y)).toBeLessThan(0.5) // arm horizontal at 90°
  expect(Math.sign(forward.nearArm.middle.x - forward.nearArm.root.x)).toBe(forward.facing)
  const back = posed(guideMotion('SHOULDER', 'LEFT', null, 10, 35, 'SIDE', true), 35)
  expect(Math.sign(back.nearArm.middle.x - back.nearArm.root.x)).toBe(-back.facing)
})
it('shows a facing hip lifting the leg outward', () => {
  const pose = posed(guideMotion('HIP', 'LEFT', 'Standing side leg raise', 5, 25, 'FRONT'), 25)
  expect(pose.view).toBe('FRONT')
  expect(Math.sign(pose.nearLeg.end.x - pose.nearLeg.root.x)).toBe(pose.facing)
})
it('tips the head forward side-on and away from the measured side facing', () => {
  const side = guideMotion('NECK', 'LEFT', 'Seated chin to chest', 15, 30)
  expect(side.view).toBe('SIDE')
  const up = posed(side, 15), down = posed(side, 30)
  expect((down.head.x - up.head.x) * down.facing).toBeGreaterThan(0)
  const facing = guideMotion('NECK', 'LEFT', 'Seated neck side tilt', 35, 50, 'FRONT')
  expect(posed(facing, 30).head.x).toBeCloseTo(0, 5) // 30° is the upright resting reading
  expect(Math.sign(posed(facing, 50).head.x)).toBe(-posed(facing, 50).facing)
})
it('ignores a facing view for joints that are only shown side-on', () => {
  expect(guideMotion('ELBOW', 'LEFT', null, 20, 90, 'FRONT').view).toBe('SIDE')
  expect(guideMotion('SHOULDER').view).toBe('FRONT')
  expect(guideMotion('NECK').view).toBe('SIDE')
})
```

- [ ] **Step 2: Run them to see them fail.** `cd web; npx vitest run --project unit src/features/exercise/guide` and `cd android; .\gradlew.bat :core:domain:test`. Expected: FAIL (wrong arity / view).
- [ ] **Step 3: Implement the rig on both platforms.** View: `view ?? default`, where default is FRONT for SHOULDER and SIDE otherwise, and FRONT is honoured only for SHOULDER, HIP and NECK. NECK is seated by default (add it to `seatedByDefault`; the existing "stand"/"sit" words still override). Side-on SHOULDER: `nearArm = arm(shoulder, a, a, a, f)` with `a = backward ? -angle : angle`, `pivot = nearArm.root`, `reach = nearArm.middle`. Facing HIP: the working leg is `leg({5.5*working, hips.y+1}, angle, angle, angle, working)` with its tip `end + way(angle + 90, working, 3)`, `pivot = root`, `reach = middle`; arms stay relaxed. NECK uses the neck base `N` (the existing `neck` point), head distance `7.5`, `pivot = shoulders`, `reach = head`:
  - side: `head = N + way(180 - angle, f, 7.5)`, `headTilt = angle * f`
  - front: `shown = max(0, angle - 30)` (30 is `NECK_FRONT_REST`, the upright reading), `head = N + way(180 - shown, -working, 7.5)`, `headTilt = -shown * working`

  `headTilt` is 0 for every other joint. `motionFrame` for NECK: `{centerX: 0, centerY: posture SEATED ? 38 : 16, span: 56}`. `guideMotionFor(rules)` / `guideMotion(rules)` pass `rules.guideView`, `rules.guideBackward`.
- [ ] **Step 4: Draw the new poses.** Web `draw.ts` and Android `feature/exercise/ExerciseGuide.kt`: rotate the head outline by `pose.headTilt` about the head centre (both `sideHead`/`frontHead` and their Android counterparts). `frontLeg` draws the shoe at the limb tip when the tip is above the floor. The range radius uses 9 for NECK, like WRIST and ANKLE. Existing `draw.test.ts` iteration over `BODY_JOINTS` must stay finite: run `npx vitest run --project unit src/features/exercise/guide` and `.\gradlew.bat :core:domain:test`. Expected: PASS.
- [ ] **Step 5: Write the failing rules tests.** In `session.test.ts`:

```ts
it('reads the guide view and direction from the definition', () => {
  const definition = { measurement_convention: '2d_joint_degrees', measured_joint: 'SHOULDER', name: 'Standing arm reach back', instructions_en: 'Reach back.', camera_view: 'side', guide_backward: true }
  const rules = prescribedRules(prescription({ exercise_versions: { id: 'p', algorithm_key: 'joint-angle-v1', definition } }))
  expect(rules?.guideView).toBe('SIDE')
  expect(rules?.guideBackward).toBe(true)
  expect(sessionPayload({ sessionId: 's', ownerId: 'o', consentId: 'c', rules: rules!, snapshot: EMPTY_SNAPSHOT, startedAt: 0, endedAt: 1 }).rules).not.toHaveProperty('guideView')
})
```

In `patient.test.ts`: `name` is `name_fil` for `'fil'` when set, else `name`; `guideName` is always the English `name`; `guideView` is decoded. In `ExerciseJsonTest.kt`: `rulesRoundTripDisplayFields` (save and read back keeps `guideView`, `guideBackward`, `exerciseNameFil`) and `uploadRulesDropDisplayFields` (`uploadRules` of that JSON has none of the three keys and keeps every other key).
- [ ] **Step 6: Implement.** Web `createRules` defaults `guideView: null, guideBackward: false`; `rules.ts` reads `camera_view`/`guide_backward`; `payload.ts` is unchanged (it lists fields explicitly). `patient.ts` adds the three `MyExercise` fields; `PatientExercisesView.tsx:19` passes `exercise.guideName, …, exercise.guideView, exercise.guideBackward`. Android `PrescriptionCache.decode` reads `camera_view`, `guide_backward`, and `name_fil` into `exerciseNameFil` (CUSTOM kind only); `ExerciseJson.rules(r)` writes the three keys only when set and reads them back; `uploadRules` removes them; `SessionStore.kt:36` uses `ExerciseJson.uploadRules(row.rulesJson)`. `displayName()` returns `exerciseNameFil` when the app's current language is Filipino and it is non-blank.
- [ ] **Step 7: Run.** `cd web; npx vitest run --project unit src/features/exercise src/data` and `cd android; .\gradlew.bat :app:testDebugUnitTest :core:domain:test :core:assessment:test`. Expected: PASS.
- [ ] **Step 8: Commit.** Message `feat: the animated guide shows side-on arm raises, side leg raises and neck movements`.

---

### Task 3: Migration — built-in prescribing and the 19 presets

**Files:**
- Create: `supabase/migrations/202612060001_stroke_exercise_presets.sql`
- Create: `supabase/tests/stroke_presets.test.sql`
- Modify: `scripts/generate_assessment_cases.py`, `shared/assessment/*.txt`, `android/core/assessment/src/test/kotlin/SharedCasesTest.kt`

**Interfaces:**
- Produces: exercises `20000000-0000-0000-0000-0000000000NN` / versions `21000000-0000-0000-0000-0000000000NN`, NN = `03`…`21`, codes `stroke-<slug>`, algorithm `joint-angle-v1`, published, active, `owner_id` null. Definition keys exactly as in the spec's "Data shape", with `suggested` keys `low_degrees, high_degrees, target_repetitions, peak_hold_ms, max_trunk_lean_degrees, minimum_cycle_ms, maximum_cycle_ms`.

- [ ] **Step 1: Write the pgTAP test.** Same shape as `supabase/tests/demo_choices.test.sql` (fixed fixture UUIDs `90…`, `as_user` helper, `set local role authenticated`). `plan(8)`:
  1. `is((select count(*)::int from public.exercises where code like 'stroke-%' and owner_id is null and active), 19, …)`
  2. a fresh therapist sees all 19 in `exercise_versions` (RLS)
  3. every preset definition has `suggested`, `camera_view`, `reading`, `name_fil`, `instructions_fil` and `validation_status = 'development'`
  4. `lives_ok` `publish_prescription` for the therapist's linked patient on preset `…003` with its suggested values and `{"minimum_cycle_ms":1000,"maximum_cycle_ms":30000,"peak_hold_ms":1000,"max_trunk_lean_degrees":15}`
  5. `lives_ok` `publish_prescription` on the neck preset `…020`
  6. `throws_ok` `create_custom_exercise(…,'NECK',…)` with `'Invalid custom exercise'`
  7. `throws_ok` `publish_prescription` on a therapist-owned `joint-angle-v1` row inserted with `measured_joint: 'NECK'`, `'Custom exercise unavailable'`
  8. `throws_ok` `publish_prescription` by therapist B on therapist A's own custom exercise, `'Custom exercise unavailable'` (unchanged rule)
- [ ] **Step 2: Run it to see it fail.** `npx --yes supabase@2.20.12 test db`. Expected: `stroke_presets.test.sql` fails on test 1 (count 0).
- [ ] **Step 3: Write the migration.** (a) `create or replace function public.publish_prescription(…)` copied from `202611110001_bilateral_sets.sql:5-51` with only lines 17–20 replaced by:

```sql
 -- A therapist's own exercise names a limb joint; a built-in one (no owner) may also measure the neck.
 if exercise.algorithm_key='joint-angle-v1' and not exists(select 1 from public.exercises e where e.id=exercise.exercise_id and (
   (e.owner_id=auth.uid() and exercise.definition->>'measured_joint' in ('SHOULDER','ELBOW','WRIST','HIP','KNEE','ANKLE'))
   or (e.owner_id is null and exercise.definition->>'measured_joint' in ('SHOULDER','ELBOW','WRIST','HIP','KNEE','ANKLE','NECK'))))
 then raise exception 'Custom exercise unavailable' using errcode='42501'; end if;
```

Keep the existing grants (re-grant if `create or replace` needs it, as earlier migrations do). (b) `insert … on conflict (id) do nothing` the 19 exercises and versions using the spec's catalogue table values, with the cycle times `1000`/`30000` for all. English names (each states the posture so the guide can choose it), with Filipino names:

| NN | name | name_fil | camera_view | guide_backward |
|---|---|---|---|---|
| 03 | Standing forward arm raise | Pagtaas ng braso sa harap, nakatayo | side | |
| 04 | Standing clasped-hands arm raise | Pagtaas ng magkahawak na kamay, nakatayo | side | |
| 05 | Standing arm raise in a V (scaption) | Pagtaas ng braso nang pa-V, nakatayo | front | |
| 06 | Standing arm reach back | Pag-abot ng braso sa likod, nakatayo | side | true |
| 07 | Seated elbow bend and straighten | Pagbaluktot at pagtuwid ng siko, nakaupo | side | |
| 08 | Seated bicep curl with a light weight | Pagbaluktot ng siko na may magaan na pabigat, nakaupo | side | |
| 09 | Seated hand to mouth | Kamay papunta sa bibig, nakaupo | side | |
| 10 | Seated wrist lift, forearm on thigh | Pagtaas ng pulso, nakapatong ang bisig sa hita | side | |
| 11 | Seated wrist bend down, forearm on thigh | Pagbaba ng pulso, nakapatong ang bisig sa hita | side | |
| 12 | Standing marching with support | Pagmartsa nang nakatayo, may hawakan | side | |
| 13 | Seated marching | Pagmartsa nang nakaupo | side | |
| 14 | Standing side leg raise with support | Pagtaas ng binti sa gilid, nakatayo, may hawakan | front | |
| 15 | Standing hamstring curl with support | Pagbaluktot ng tuhod pahuli, nakatayo, may hawakan | side | |
| 16 | Standing mini squat with support | Bahagyang pag-squat, nakatayo, may hawakan | side | |
| 17 | Standing step taps with support | Pagtapik ng paa sa baitang, nakatayo, may hawakan | side | |
| 18 | Seated toe raise | Pagtaas ng daliri ng paa, nakaupo | side | |
| 19 | Standing toe raise with support | Pagtaas ng daliri ng paa, nakatayo, may hawakan | side | |
| 20 | Seated chin to chest | Baba papunta sa dibdib, nakaupo | side | |
| 21 | Seated neck side tilt | Pagkiling ng ulo sa gilid, nakaupo | front | |

`reading` is `limited` for 05, 10, 11, 18, 19, 20, 21 and `standard` otherwise. Low/high/reps/hold/lean per the spec table (spec #03→03 … the spec rows are already numbered 03–21 in this order). Instructions (EN and FIL), each 2–5 sentences: camera placement and which side faces it; what must stay visible ("your shoulder, hip and [limb] in view"; for leg exercises "your whole body, feet included"); the movement in plain words; a safety line ("Stop if you feel pain or dizziness." plus "Keep a sturdy chair or counter within reach." for standing, and "Move your head slowly and never force it." for the neck). For 21: "The side you are assigned is the side of the neck that stretches: tilt your head toward the other shoulder." For 10/11: rest the forearm on the thigh with the hand past the knee.
- [ ] **Step 4: Apply and test.** `npx --yes supabase@2.20.12 migration up`, then `npx --yes supabase@2.20.12 test db`, then `python scripts/test_custom_exercises.py`, `python scripts/test_bilateral_sets.py` and `python scripts/verify_backend_migrations.py`. Expected: all pass; `stroke_presets.test.sql` 8/8 ok.
- [ ] **Step 5: Each preset counts on both engines.** In `scripts/generate_assessment_cases.py` add a `PRESETS` list of `(NN, joint, low, high, hold_ms)` copied from the migration (comment: "must match 202612060001_stroke_exercise_presets.sql"). For each, add a case `preset-NN` with rules `kind=CUSTOM joint=<joint> name=Preset low=<low> high=<high> hold=<hold> min=1000`, starting from a rest angle of `low - 5` (six frames, then `start()`, never from 10°, so ankle and seated-hip presets don't trip the 600°/s outlier limit), rising in 5° steps to `high + 3`, holding for `hold/100 + 2` frames, returning in 5° steps to `low - 5`, then three rest frames. Regenerate cases and expected answers (Task 1 Steps 1, 2 and 4). Add `presetCasesCountOneRepetition` to the Kotlin `SharedCasesTest`: every `preset-*` case ends with 1 completed and 0 incomplete. Run `.\gradlew.bat :core:assessment:test` and `cd web; npx vitest run --project unit src/features/exercise/assessment`. Expected: PASS (the web reproduces Kotlin's answers for every preset).
- [ ] **Step 6: Commit.** Message `feat: 19 built-in mild-stroke exercises any therapist can prescribe, including two neck exercises`.

---

### Task 4: Catalogue decoding on both apps — suggestion, reading, built-in, Filipino name

**Files:**
- Modify: `web/src/data/catalogue.ts`, `web/src/data/workspace.ts:44`, `web/src/data/admin.ts:72-89`, `web/src/features/admin/types.ts`
- Modify: `android/core/domain/src/main/kotlin/com/motivance/domain/Rehabilitation.kt:5`, `android/app/src/main/java/com/motivance/data/remote/CatalogueJson.kt`, `android/app/src/main/java/com/motivance/data/remote/SupabaseAuthRepository.kt:238` (admin decode and its select), `android/app/src/main/java/com/motivance/feature/admin/AdminCatalogue.kt` (wherever it derives "custom" from the algorithm)
- Test: `web/src/data/catalogue.test.ts`, `web/src/data/admin.test.ts`, `android/app/src/test/java/com/motivance/data/remote/CustomExerciseJsonTest.kt`

**Interfaces:**
- Consumes: Task 2 `GuideView`.
- Produces (web): `type Suggested = { low: number; high: number; repetitions: number; holdMs: number; leanDegrees: number; minimumCycleMs: number; maximumCycleMs: number }`; `CatalogueExercise` gains `suggested: Suggested | null`, `limitedReading: boolean`, `guideName: string`, `guideView: GuideView | null`, `guideBackward: boolean`; `custom` now means "has an owner"; `decodeCatalogue(rows, account, language: string)` puts `name_fil` in `name` for `fil`. Export `readSuggested(value: unknown): Suggested | null`.
- Produces (Android): `data class SuggestedTargets(val low:Double,val high:Double,val repetitions:Int,val holdMs:Long,val leanDegrees:Double,val minimumCycleMs:Long,val maximumCycleMs:Long)` in `Rehabilitation.kt`; `CatalogueExercise` gains `suggested:SuggestedTargets?=null`, `limitedReading:Boolean=false`, `nameFil:String=""`, `guideView:GuideView?=null`, `guideBackward:Boolean=false`; `custom` = owned; `CatalogueJson.suggested(definition:JSONObject):SuggestedTargets?`; `@Composable fun CatalogueExercise.displayName():String` (Filipino name when the app language is Filipino and it is non-blank).
- A suggestion is valid only if every key is a finite number and: `0 ≤ low`, `high ≤ 180`, `high > low + 10`, `repetitions` integer 1–1000, `100 ≤ minimumCycleMs ≤ 30000`, `minimumCycleMs < maximumCycleMs ≤ 300000`, `0 ≤ holdMs ≤ 5000`, `0 ≤ leanDegrees ≤ 90` (the `publish_prescription` limits). Otherwise null.

- [ ] **Step 1: Write the failing tests (web shown; mirror each in `CustomExerciseJsonTest.kt`).**

```ts
const preset = { name: 'Standing forward arm raise', name_fil: 'Pagtaas ng braso sa harap, nakatayo', measurement_convention: '2d_joint_degrees', measured_joint: 'SHOULDER',
  instructions_en: 'Raise.', camera_view: 'side', reading: 'standard',
  suggested: { low_degrees: 20, high_degrees: 90, target_repetitions: 10, peak_hold_ms: 1000, max_trunk_lean_degrees: 15, minimum_cycle_ms: 1000, maximum_cycle_ms: 30000 } }
const row = (definition: object, owner: string | null = null) => ({ id: 'p', version: 1, algorithm_key: 'joint-angle-v1', definition, exercises: { id: 'e', owner_id: owner } })
it('a built-in joint-angle exercise is not custom', () => {
  expect(decodeCatalogue([row(preset)], 'therapist', 'en')[0]).toMatchObject({ custom: false, selectable: true, joint: 'SHOULDER', guideView: 'SIDE' })
  expect(decodeCatalogue([row(preset, 'therapist')], 'therapist', 'en')[0]?.custom).toBe(true)
})
it('reads the suggested starting values', () => {
  expect(decodeCatalogue([row(preset)], 't', 'en')[0]?.suggested).toEqual({ low: 20, high: 90, repetitions: 10, holdMs: 1000, leanDegrees: 15, minimumCycleMs: 1000, maximumCycleMs: 30000 })
})
it('ignores an invalid suggestion', () => {
  for (const bad of [{ ...preset.suggested, high_degrees: 25 }, { ...preset.suggested, low_degrees: '20' }, { ...preset.suggested, peak_hold_ms: -1 }, { low_degrees: 20 }, 'x'])
    expect(decodeCatalogue([row({ ...preset, suggested: bad })], 't', 'en')[0]?.suggested).toBeNull()
})
it('names a preset in Filipino and marks limited reading', () => {
  const item = decodeCatalogue([row({ ...preset, reading: 'limited' })], 't', 'fil')[0]
  expect(item).toMatchObject({ name: 'Pagtaas ng braso sa harap, nakatayo', guideName: 'Standing forward arm raise', limitedReading: true })
  expect(decodeCatalogue([row({ ...preset, name_fil: ' ' })], 't', 'fil')[0]?.name).toBe('Standing forward arm raise')
})
```

`admin.test.ts`: a `joint-angle-v1` exercise with `owner_id: null` decodes `custom: false`; with an owner, `custom: true`.
- [ ] **Step 2: Run to see them fail.** `cd web; npx vitest run --project unit src/data` and `cd android; .\gradlew.bat :app:testDebugUnitTest --tests '*CustomExerciseJsonTest*'`. Expected: FAIL.
- [ ] **Step 3: Implement.** Web: `decodeCatalogue` gets `language`; `workspace.ts` passes the active i18n language (thread it from the caller the way `loadMyExercises` receives it); `custom = row.algorithm_key === CUSTOM_ALGORITHM && owner !== null`. `admin.ts` selects `owner_id` and sets `custom = owner_id !== null`. Android: `CatalogueJson.decode` sets `custom = algorithm == CUSTOM_ALGORITHM && owner != null` and fills the new fields; the admin decode selects `owner_id` and the admin "custom" label uses it.
- [ ] **Step 4: Run.** Same commands as Step 2, plus `npm run typecheck`. Expected: PASS. Fix compile errors in callers of `decodeCatalogue` and in `web/src/gallery/fixtures.ts` (add the new fields with neutral values).
- [ ] **Step 5: Commit.** Message `feat: the exercise list reads built-in presets with suggested targets and Filipino names`.

---

### Task 5: Assign forms pre-fill suggested values; notes and labels

**Files:**
- Create: `web/src/features/therapist/startingValues.ts`, `web/src/features/therapist/startingValues.test.ts`
- Modify: `web/src/features/therapist/AssignmentEditorView.tsx:57-104`, `web/src/features/therapist/ExercisesView.tsx`
- Modify: `android/app/src/main/java/com/motivance/feature/rehabilitation/ConnectedScreens.kt:299-358,540-541`
- Create: `android/app/src/test/java/com/motivance/feature/rehabilitation/StartingValuesTest.kt`
- Strings: Android `exercise_limited_reading`, `exercise_suggested_applied`; web `assign.limitedReading`, `assign.suggestedApplied` (EN/FIL). Copy: limited = "The camera may read this exercise less reliably." / "Maaaring hindi gaanong tumpak ang pagbasa ng camera sa ehersisyong ito."; applied = "Suggested starting values filled in. Change them for this patient." / "Nailagay na ang mungkahing panimulang halaga. Baguhin ayon sa pasyente."

**Interfaces:**
- Consumes: Task 4 `Suggested` / `SuggestedTargets`, `CatalogueExercise` fields.
- Produces (web): `startingValues(chosen: CatalogueExercise | undefined, editing: boolean): StartingValues | null`, with `StartingValues = { low: number; high: number; repetitions: number; minimum: string; maximum: string; hold: string; lean: string }` (seconds text via the editor's existing `secondsText`, which moves to `startingValues.ts` and is imported back).
- Produces (Android): `internal data class StartingFields(val low:String,val high:String,val reps:String,val minimum:String,val maximum:String,val hold:String,val lean:String)` and `internal fun startingFields(chosen:CatalogueExercise?,editing:Boolean):StartingFields?` (using the existing `degrees` and `Seconds.text`).

- [ ] **Step 1: Write the failing tests (web; mirror in `StartingValuesTest.kt`).**

```ts
it('fills a new assignment from the suggestion', () => {
  expect(startingValues(preset, false)).toEqual({ low: 20, high: 90, repetitions: 10, minimum: '1', maximum: '30', hold: '1', lean: '15' })
})
it('keeps saved values when editing', () => { expect(startingValues(preset, true)).toBeNull() })
it('leaves the form alone without a suggestion', () => { expect(startingValues({ ...preset, suggested: null }, false)).toBeNull() })
```

(`preset` is a `CatalogueExercise` fixture with the Task 4 suggestion; seconds text must match what `secondsText(1000)` already produces — adjust the expected strings to that function's real output.)
- [ ] **Step 2: Run to see it fail.** `npx vitest run --project unit src/features/therapist/startingValues.test.ts`; `.\gradlew.bat :app:testDebugUnitTest --tests '*StartingValuesTest*'`. Expected: FAIL.
- [ ] **Step 3: Implement and wire.** On exercise choice (web `onClick` at line 99, Android `SelectionTile` click at line 348), call `startingValues(item, Boolean(existing))` / `startingFields(item, existing!=null)` and, when non-null, set every form field and show the "applied" note under step 3. Show the limited-reading note on the exercise tile and in the review card when `limitedReading`. Use `displayName()` (Android) for tile titles; web names are already localized. Android `CatalogueExercise.guide()` passes `guideView`, `guideBackward` and keeps the English `name`. Web `ExercisesView` shows the limited note in the built-in table.
- [ ] **Step 4: Run.** `cd web; npm run typecheck; npm run lint; npx vitest run --project unit src/features/therapist`; `cd android; .\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest`. Expected: PASS.
- [ ] **Step 5: Commit.** Message `feat: picking a built-in exercise fills in its suggested starting values on web and Android`.

---

### Task 6: Full verification, documentation and issue

**Files:**
- Create: `docs/validation/STROKE-EXERCISE-PRESETS.md`
- Modify: `docs/validation/POST-IMPLEMENTATION-CHECKLIST.md`, `docs/architecture/DATABASE.md`, `docs/PLAN.md`, `docs/validation/CUSTOM-EXERCISES.md` ("Known limits": point to the presets for NECK and note built-in exercises have no owner)

- [ ] **Step 1: Full local runs.** `python scripts/generate_assessment_cases.py --check`; `python scripts/check_admin_parity.py`; web `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:contract` (local Supabase; if Android's decoder fixture is reported stale, refresh it with `UPDATE_ANDROID_FIXTURE=1` and rerun the Android unit tests); Android `.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest :core:assessment:test :core:domain:test`; `:app:connectedDebugAndroidTest` on the Pixel 6 AVD if it is running (record if not run). Expected: all pass. Rerun a lone `PushNotifierTest` failure by itself before treating it as real.
- [ ] **Step 2: Screens.** Capture the web assign form with a preset chosen (values filled, note shown) and the guide for 03, 06, 14, 20 and 21 into `docs/validation/stroke-presets/`.
- [ ] **Step 3: Write the evidence document.** `STROKE-EXERCISE-PRESETS.md`, in the style of `CUSTOM-EXERCISES.md`: what was added, the 19 exercises with values, the excluded list, the neck geometry, the guide limits (mini squat and step taps shown as a knee bend), the access rules, the deployment order (migration before the app version; older apps hide NECK exercises), and an evidence table with only the commands actually run and their results. State that no therapist, patient or physical-camera check was executed.
- [ ] **Step 4: Checklist items** in `POST-IMPLEMENTATION-CHECKLIST.md`, marked deferred: a therapist reviews every suggested value and instruction; a Filipino speaker reviews the names and instructions; a real camera checks each exercise, starting with the limited ones (05, 10, 11, 18, 19, 20, 21) and the neck resting angle facing the camera; a patient-facing check that the guide demonstrations are understood.
- [ ] **Step 5: Architecture notes.** `DATABASE.md`: the migration, the publish rule change and the definition keys. `PLAN.md`: one line under the exercise catalogue.
- [ ] **Step 6: Commit.** Message `docs: evidence and follow-up checks for the mild-stroke presets`.
- [ ] **Step 7: GitHub issue (ask the owner first).** With the owner's OK, open one issue ("Built-in mild-stroke exercises with suggested targets, and neck exercises") with the evidence summary, then close it as solved per `docs/SPRINTS.md`, leaving the deferred checks in the checklist. Push to `develop` only if the owner asks.
