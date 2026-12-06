# Built-in mild-stroke exercise presets — design

Date: 2026-12-06. Status: awaiting owner approval.

## Intent

Therapists treating mild-stroke patients should be able to pick a real, named rehabilitation exercise for each body part the camera can read, with sensible starting targets already filled in, instead of building every exercise as a custom one and typing angles from scratch. The starting values carry the clinical knowledge (the ankle needs very different angles from the elbow), so they must appear where the therapist prescribes, not only in a document. The owner asked that exercises the camera cannot read be left out, and that head exercises be added where possible.

## Goals

- A built-in catalogue of 19 mild-stroke exercises covering the shoulder, elbow, wrist, hip, knee, ankle and neck, visible to every therapist.
- A new measured joint, **NECK**, so two head exercises can be counted.
- Each exercise carries English and Filipino names and instructions with camera placement (side-on or facing), and suggested starting targets: low angle, high angle, repetitions, hold, trunk-lean limit and cycle times.
- The assign form on **web and Android** pre-fills those targets when a therapist picks one of these exercises for a new assignment. The therapist can change every value.
- Exercises the camera reads less reliably are marked in the app, so a therapist knows before prescribing.

## Non-goals

- No arm-only / partial-body tracking (discussed; deferred).
- No change to the repetition rules themselves (direction, hold, timing logic).
- No suggested values for therapist-authored custom exercises, and no UI for editing suggested values.
- NECK is not offered in the custom-exercise joint picker or the visual focus picker; it exists for the built-in head exercises only.
- No change to the existing Elbow flexion and Shoulder abduction rows; their current form defaults (20°–90°, 5 reps) already suit them.

## Anti-goals

- Presenting the values as clinically validated. They are an engineering draft from common mild-stroke home-programme practice and are labelled `validation_status: "development"` until a therapist reviews them.
- Including an exercise the engine cannot read or would count wrongly (see Excluded).
- Overwriting values a therapist already set when editing an existing assignment.
- The web and Android engines giving different counts for the same neck movement.

## Constraints (from the current engine)

- One joint angle per exercise; a repetition goes from at-or-below `low` up to `high` and back, with the hold at the high end. Movements whose effort ends at a straighter joint are excluded.
- Upright only: every frame needs the same-side shoulder and hip plus the measured chain, confident and inside the frame. Hip, knee and ankle exercises therefore need the whole body, feet included, in view.
- `high > low + 10`, `0 ≤ low`, `high ≤ 180`, repetitions 1–1000, trunk lean 0–90.
- Angle conventions (`domain.ts` / `Exercise.kt`): shoulder reads 0° with the arm at the side; elbow, wrist, hip, knee and neck read 0° straight; the ankle reads about 90° with the foot flat; sitting puts the hip near 90°.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Catalogue rows only, values in a document | Smallest; therapists retype angles every time. |
| **B (chosen)** | Catalogue rows plus suggested targets stored in each exercise definition; both assign forms pre-fill them | Touches both apps; puts the values where prescribing happens. |
| C | New built-in engine exercise kinds per exercise | Most work in both engines, server checks and shared cases; measures nothing more. |

The owner chose B. The head exercises add one joint to the existing joint-angle measurement rather than a new exercise kind, which keeps B's shape.

## The NECK joint

- Chain: hip → shoulder → ear, vertex at the shoulder, MediaPipe indices left `[23, 11, 7]`, right `[24, 12, 8]` (the existing "+1 for right" rule holds). Landmark ring at the ear (7 / 8).
- `straightIsZero = true`: 0° when the ear sits on the line continuing up the trunk; the angle grows as the ear moves away from it.
- Side-on, bending the chin to the chest moves the ear forward and down: the angle increases.
- Facing the camera, the ear sits inside the shoulder line, so the neck rests at roughly 25°–35°. Tilting the head **away** from the measured side increases the angle. The prescribed side is therefore the side of the neck being stretched, and the instructions say "tilt your head toward the other shoulder".
- Added identically to web `domain.ts` (`BodyJoint`, `BODY_JOINTS`, `JOINTS`) and Android `Exercise.kt` (`BodyJoint`), to the overlay/protractor, and to the shared assessment cases (`scripts/generate_assessment_cases.py`, both `SharedCases` tests) with neck-flexion and neck-tilt cases.
- Animated guide (web `features/exercise/guide`, Android equivalent): a neck motion that tilts the head about the neck base, side-on for flexion and facing for tilt, on both demonstration models.
- Server: a new migration redefines the latest `publish_prescription` and `ingest_session` so a `joint-angle-v1` exercise **without an owner** may measure NECK. `create_custom_exercise` and the `focus_joint` list stay limited to the six limb joints.
- An older app that does not know NECK drops these two exercises from its catalogue (the decoder already skips unknown joints); a patient on an older app with a neck prescription sees "assignment unavailable", as with any exercise that app cannot measure.

## The catalogue

New owner-less exercises with fixed IDs `20000000-0000-0000-0000-0000000000NN` (versions `21000000-…-0000000000NN`), algorithm `joint-angle-v1`, published, active. Values are low° / high° / reps / hold ms / trunk-lean °. **Limited** = the camera reads it less reliably; shown as such in the app and checked first on a real camera.

| # | Exercise | Joint | Camera | Low | High | Reps | Hold | Lean | Reading |
|---|---|---|---|---|---|---|---|---|---|
| 03 | Shoulder flexion (forward arm raise) | SHOULDER | side-on | 20 | 90 | 10 | 1000 | 15 | standard |
| 04 | Clasped-hands arm raise (stronger arm assists) | SHOULDER | side-on | 20 | 110 | 10 | 1000 | 15 | standard |
| 05 | Scaption (arm raise in a "V", thumb up) | SHOULDER | facing | 20 | 90 | 10 | 1000 | 15 | limited: arm moves partly toward the camera |
| 06 | Shoulder extension (arm back), standing | SHOULDER | side-on | 10 | 35 | 10 | 1000 | 15 | standard |
| 07 | Elbow flexion and extension, seated | ELBOW | side-on | 20 | 110 | 10 | 500 | 15 | standard |
| 08 | Bicep curl with a light weight or water bottle | ELBOW | side-on | 20 | 110 | 10 | 500 | 15 | standard |
| 09 | Hand to mouth (functional reach) | ELBOW | side-on | 20 | 120 | 10 | 500 | 15 | standard |
| 10 | Wrist extension, forearm resting on the thigh | WRIST | side-on | 10 | 40 | 10 | 1000 | 15 | limited: coarse finger landmark |
| 11 | Wrist flexion, forearm resting on the thigh, palm down | WRIST | side-on | 10 | 40 | 10 | 1000 | 15 | limited: coarse finger landmark |
| 12 | Standing marching (hip flexion), hand on support | HIP | side-on | 15 | 60 | 10 | 500 | 20 | standard |
| 13 | Seated marching | HIP | side-on | 95 | 115 | 10 | 500 | 15 | standard |
| 14 | Standing hip abduction (side leg raise), hand on support | HIP | facing | 5 | 25 | 10 | 1000 | 25 | standard |
| 15 | Standing knee flexion (hamstring curl), hand on support | KNEE | side-on | 15 | 70 | 10 | 1000 | 20 | standard |
| 16 | Mini squat, hands on support | KNEE | side-on | 10 | 45 | 10 | 1000 | 35 | standard |
| 17 | Step taps onto a low step, hand on support | KNEE | side-on | 10 | 45 | 10 | 500 | 20 | standard |
| 18 | Seated toe raise (ankle dorsiflexion) | ANKLE | side-on | 95 | 110 | 10 | 1000 | 15 | limited: coarse foot landmark, small range |
| 19 | Standing toe raise, back near a wall, hand on support | ANKLE | side-on | 95 | 110 | 10 | 1000 | 15 | limited: coarse foot landmark, small range |
| 20 | Neck flexion (chin to chest), seated | NECK | side-on | 15 | 30 | 5 | 2000 | 15 | limited: small range, not yet checked on a person |
| 21 | Neck side tilt (ear toward the other shoulder), seated | NECK | facing | 35 | 50 | 5 | 2000 | 15 | limited: resting angle varies by person |

Timing for all: minimum cycle 1000 ms, maximum cycle 30000 ms (slower, controlled movement suits mild stroke). Confidence stays at the 0.7 default.

Every exercise's instructions state: the camera placement, which side of the body faces it, which body parts must stay visible, a safety line (stop if pain, dizziness or loss of balance; keep a stable support within reach for standing exercises; move the neck slowly and never force it), and the movement itself. Filipino names and instructions are written alongside; a native-speaker review goes on the follow-up checklist.

### Excluded, with reason

| Exercise | Reason |
|---|---|
| Seated knee extension, sit-to-stand, heel raises, overhead triceps extension, wall push-ups | Effort ends at the straighter angle; the hold would fall at the wrong end (needs a direction setting). |
| Bridging, side-lying and lying exercises | Upright only. |
| Forearm turning, finger, grip and pinch work | No 2D angle MediaPipe Pose can read. |
| Head turning, trunk rotation | The movement is toward the camera; a flat image has no usable angle. |
| Chin tuck, neck extension (looking up) | Chin tuck barely moves the ear; looking up passes through 0° and reads in both directions. |
| Balance, walking, weight shifting, reaching for targets, breathing | Not one joint angle. |
| Trunk side bends, forward reaches, table slide | The trunk-lean check rejects them, or the table hides the hip. |
| Standing hip extension, wrist side-to-side | Range within measurement noise. |

## Data shape

Added to the existing `definition` JSON of each new version:

```json
"name_fil": "…",
"camera_view": "side" | "front",
"reading": "standard" | "limited",
"suggested": { "low_degrees": 20, "high_degrees": 90, "target_repetitions": 10,
  "peak_hold_ms": 1000, "max_trunk_lean_degrees": 15,
  "minimum_cycle_ms": 1000, "maximum_cycle_ms": 30000 }
```

Plus the usual `name`, `measured_joint`, `measurement_convention: "2d_joint_degrees"`, `validation_status: "development"`, `instructions_en`, `instructions_fil`. `name_fil` is shown in the Filipino locale, falling back to `name` (my call: today a `joint-angle-v1` name is shown untranslated).

## Behaviour in the apps

- Catalogue decoding (web `catalogue.ts`, Android `CatalogueJson`) reads `suggested`, `camera_view`, `reading` and `name_fil`, and validates `suggested` with the same limits as `createRules` / `ExerciseRules`. Invalid or missing → no suggestion; the form falls back to today's defaults.
- A built-in `joint-angle-v1` exercise (no owner) is shown as built-in, not as "custom", in the exercise list.
- A `limited` exercise shows a short note in the exercise list and the assign form: the camera may read it less reliably.
- Assign form: on a **new** assignment, choosing an exercise with a suggestion sets low, high, reps, hold, trunk lean and cycle times. Switching to another exercise re-applies that exercise's suggestion. Editing an existing assignment never overwrites its values.
- These are therapist features, so `ADMIN-PARITY.md` is unaffected; if the administrator catalogue view lists exercises, it shows the built-in label and the reading note on both apps.

## Deliverables

- Migration `supabase/migrations/202612060001_stroke_exercise_presets.sql`: the NECK allowance in `publish_prescription` / `ingest_session` for owner-less exercises, and the 19 seed rows (idempotent by fixed IDs). SQL tests: readable by any therapist, prescribable, a NECK session ingests, a custom NECK exercise is still refused.
- Web and Android: NECK joint, overlay and animated guide; decoding `suggested` / `reading` / `name_fil`; pre-filling the assign form; built-in labelling; the limited-reading note. Unit tests on both (decode, invalid suggestion ignored, edit not overwritten, neck angle in both views).
- Shared assessment cases regenerated with neck cases; both engines pass them.
- A synthetic-landmark test per preset on both engines: a movement through the suggested range counts one repetition.
- `docs/validation/STROKE-EXERCISE-PRESETS.md` with evidence, and items in `POST-IMPLEMENTATION-CHECKLIST.md`: therapist review of every value, Filipino review, a real-camera check of each exercise (limited ones first, neck resting angles especially).
- GitHub issues per `docs/SPRINTS.md`. Not deployed to hosted Supabase.

## Found while planning

- `publish_prescription` (latest in `202611110001_bilateral_sets.sql`) refuses any `joint-angle-v1` exercise the caller does not own, so the migration must also let any therapist prescribe an **owner-less** one. `ingest_session` needs no change: it takes the measured joint from the definition.
- Both apps call every `joint-angle-v1` exercise "custom" (Android shows a Remove button for it; the web lists it under the therapist's own). "Custom" becomes "has an owner", in the therapist catalogue and the administrator catalogue on both apps.
- The animated guide draws the shoulder only from the front and everything else side-on, so forward raise, arm back, side leg raise and both neck exercises would be demonstrated wrongly. The guide takes the exercise's `camera_view`, and a new `guide_backward: true` for the arm-back exercise, and gains a side-on shoulder, a facing hip and a neck (head moving about the neck base). These reach the guide through display-only fields on the exercise rules (on Android also the Filipino name, which the patient screens read from the rules), which are never part of the uploaded session.
- The guide chooses seated or standing from words in the English name, so every preset name says "Seated" or "Standing". It shows the measured joint only: mini squat and step taps are demonstrated as a knee bend, not the whole-body movement. That limit goes in the validation document; therapists can attach their own video.

## Left to the builder

Exact instruction wording, UI copy for the suggested-values hint and the limited-reading note, the neck guide animation's look, and test file placement.
