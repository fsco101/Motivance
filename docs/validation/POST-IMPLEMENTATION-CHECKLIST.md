# Post-implementation checks for Sprints 1 through 4

The user explicitly deferred therapist and physical-device checks until after implementation. These checks are **follow-up verification, not development blockers**. Leave unexecuted checks unchecked and record actual results; implementation does not itself establish clinical accuracy. The supported development catalogue is usable without therapist sign-off.

Solved implementation issues and implemented sprint milestones may close while these checks remain unexecuted, per the user's standing instruction. Preserve their original false acceptance records and explicit deferrals in sprint JSON. A closed implementation issue never represents therapist approval or a physical/clinical test pass. Confirm the S1 protocol approval owner, actual two-phone inventory, wireframe review and exercise feasibility decisions during the corresponding checks below.

## Installation and logo

- [ ] Open `android/`, sync Gradle with JDK 17, and run the debug `app` on the intended phone.
- [ ] Confirm the supplied Motivance logo appears on the launcher and landing/auth/dashboard headers; check a circular and a rounded-square launcher mask.
- [ ] Check readable contrast, 48dp touch targets, English/Filipino copy, large fonts and TalkBack. Check form validation and scrolling with the keyboard visible.
- [ ] Review the refined patient/therapist home cards, parent-screen Back controls, administrator sections, expandable filters/timing fields, and operation-specific loading/error announcements on physical phones with representative users in both languages. Emulator evidence is recorded in `WORKSPACE-UI-REFINEMENT.md`; therapist wording, TalkBack and physical-device usability remain unexecuted.
- [ ] Review the refined loading/login/signup/recovery screens on physical phones: TalkBack password visibility labels and loading/error announcements, keyboard Next/Done, rotation with credentials cleared, and patient/therapist wording. Emulator screenshots and synthetic flow tests are recorded in `AUTH-UI-REFINEMENT.md`; these physical and human checks remain unexecuted.
- [ ] Verify emulator/USB-phone/hosted URL selection using `docs/operations/ENVIRONMENT.md`. Test the two local accounts; no privileged key should exist in the APK.

## Therapist-to-patient workflow

- [ ] Review the detailed signup/privacy agreement and profile editing with representative users in both languages: age derived from birthdate, immutable email, profile photo upload, current-password verification and connected-therapist demographic visibility. Review privacy wording, consent comprehension and any minor/guardian procedures with the deployment owner before live enrollment. These human/physical checks remain unexecuted; automated profile checks are separate engineering evidence.
- [ ] After `202611170001_profile_photo_storage.sql` is applied to the hosted project, on a physical phone, pick, crop (drag, pinch, slider and the TalkBack move actions), upload, replace and remove a profile photo. Confirm the crop is what was framed, a linked therapist and an administrator see it, an unrelated account does not, and an administrator can remove it. Run `scripts/cleanup_profile_photos.py --target hosted --apply` and confirm the retired file is gone from the `avatars` bucket. Engineering tests ran against local Storage and an emulator build only (`PROFILE-PHOTO-STORAGE.md`).
- [ ] Have the deployment owner review whether the `system-purpose-v1` privacy agreement needs a new version that names profile photos and says that anyone with a photo's link can open it. The app currently shows a just-in-time notice on the photo card and leaves the agreement text unchanged. Photos are no longer sent to Cloudinary; if a Cloudinary account was ever configured, delete its `motivance/avatars` folder.
- [ ] With representative patients on physical phones, in both languages, review the 4-step signup flow from `SIGNUP-STEPPED-FLOW.md`:
  - The step progress is understood, and Back/Edit return to the right place without losing entries.
  - The errors shown after Continue are clear.
  - The password checklist is understood.
  - The privacy key points are read before consent, and "Read the full agreement" is found.
  - TalkBack announces the step header, requirement states, avatar radio tiles and errors.
  - The keyboard Next/Done order works.
  - A fluent reviewer checks the new Filipino strings, and the deployment owner confirms the privacy key points match the full agreement.

- [ ] Therapist creates an invitation for an email without entering a patient password. Patient registers/confirms that email, accepts the shared code and appears in the therapist's list. A mismatched email and expired invitation must fail.
- [ ] Create left/right elbow-flexion and shoulder-abduction prescriptions, including low/high targets, repetitions, cycle timing, hold and visible trunk-lean threshold.
- [ ] Edit a prescription and confirm a new version is appended. A session already started retains its original version/targets.
- [ ] Patient refreshes Exercises, sees instructions, version and last download time, and starts the selected assignment. Confirm invalid fields are disabled/rejected and an expired cache has a refresh action.
- [ ] Revoke the link. Confirm future therapist reads fail immediately and new queued uploads for revoked assignments are rejected. A disconnected phone can retain downloaded instructions for up to 72 hours after its last refresh (#161); it cannot discover revocation while offline.

## Camera, ROM and repetitions

- [ ] Test front/back camera, portrait/landscape, 0/90/180/270 orientation, denied/revoked permission, background/return and process termination. Resume requires fresh tracking and does not count a partial cycle twice.
- [ ] Verify correct anatomical side, camera plane and required visible joints. Elbow uses a side-on view; shoulder abduction uses a front view. Verify overlay alignment for mirroring and letterboxing.
- [ ] On physical phones with real pose output, check the calculation overlay from `SKELETON-CALCULATION-OVERLAY.md`:
  - The protractor stays on the measured joint, front and back camera, in portrait.
  - The 0° reference, the low/high ticks and the live arc match a goniometer reading at the therapist thresholds.
  - The step cards and hold bar follow real repetitions.
  - The gauge and step announcements work with TalkBack.
  - Therapists review the rule sentence and source line, and a fluent reviewer checks the new Filipino strings.
- [x] Rerun `CameraLifecycleTest` on an emulator. It first failed on 2026-11-04 on the Pixel_6 AVD because its host-webcam camera never opened (CameraX stuck in `PENDING_OPEN`). The same day, after a cold boot (`-no-snapshot-load`), the full instrumented suite passed 48/48, including this test. This is an emulator engineering check only; the physical-phone camera checks above remain unexecuted.
- [ ] Check no person, two people, occlusion, confidence loss, out-of-frame joints, large position jumps and trunk lean. Invalid frames must show an unavailable angle and preserve valid ROM extrema/counts.
- [ ] Replay full, incomplete, jittering, excessively fast and timed-out cycles. Check feedback and persisted completed/incomplete reason totals.
- [ ] With a qualified therapist, determine positioning, eligibility, comfortable movement limits, exclusions and stop criteria. Compare stationary holds against a documented goniometer/reference convention; do not treat model-estimated depth as reference truth.
- [ ] Record error, human repeatability, repetition agreement and valid/invalid tracking rates per exercise/side/device, including failed samples in denominators. The mathematical sweep in `sprint-02-synthetic-results.json` is code verification only.
- [ ] Review the proposed gates in `SPRINT-01-PROTOCOL.md` before collecting evaluation data: angle MAE <=10 degrees, repeated-hold difference <=5 degrees, count agreement >=95%, tracking coverage >=90%. Record accepted/revised thresholds before observing outcomes; these are provisional engineering gates.

## Offline, consent and uploads

- [ ] Grant movement-summary consent separately from camera permission. Confirm a consent event is stored before the first prescribed session checkpoint, even offline.
- [ ] Complete a cached assignment in airplane mode; restart the app, reconnect and verify exactly one server session plus one measurement record. Check pending/uploaded/failed/auth-required text.
- [ ] Simulate a dropped response after the server commits. The same stored UUID/payload must retry once logically; a changed payload with the same UUID must be rejected.
- [ ] Interrupt during a draft, database write and upload. Drafts restore as interrupted; saved totals remain; upload resumes from the durable outbox.
- [ ] Force expiry/revocation of the refresh token, sign in again, and retry. Confirm another account cannot drain the previous account's outbox. Logout removes tokens and cached prescriptions while retaining owner-scoped pending results.
- [ ] Withdraw consent. New recording requires a new explicit grant; later sessions using the old grant must fail server validation. Earlier completed records remain until the deletion process is reviewed.
- [ ] Submit export/delete requests. Confirm a request ID/status is recorded and shown; the UI must not claim that data/backups have already been erased or exported.
- [ ] Verify a v1-to-v2 Room upgrade preserves existing records. Legacy pending payloads without persisted consent are retained as review-required and are not uploaded retroactively.

## Performance and deployment follow-up

- [ ] On at least a lower-spec and a mid-range physical phone, record model/app/OS/camera, image dimensions, lighting, distance and view. Run a controlled 15-minute test without concurrent host builds.
- [ ] Record processed FPS, median/p95 inference latency, total feedback latency, memory, battery and thermal state. Compare with the provisional median <=150ms / p95 <=250ms gate. The earlier emulator/laptop-webcam p95 of 634ms is a profiling concern, not a measured phone limit.
- [ ] Confirm quality gates, overlay alignment and repetition timing still work after any GPU/resolution/preview optimization.
- [ ] Review the development retention policy: automatic deletion is disabled, records are reviewed after 365 days, and deletion/export requests require a trusted operator. Set actual retention, request turnaround, account deletion and backup expiry in the deployment runbook before collecting pilot data.
- [x] Apply the Gmail sender to local Docker Auth and verify TLS authentication and runtime settings. See `docs/validation/smtp-connection-results.json`. No inbox delivery is claimed; hosted setup is separate.
- [ ] Verify signup delivery to an authorized Gmail inbox, confirmation/resend, unconfirmed sign-in rejection, reset/resend, invalid/expired-code handling, throttling, old-password rejection and new-password sign-in. See `docs/operations/AUTH-EMAIL.md`; local capture, SMTP login and emulator tests do not establish inbox deliverability.
- [ ] Exercise hosted email delivery, production RLS/RPC permissions, protected token restore, signed-release installation, backup restore and incident ownership. Do not copy local fixtures or local passwords into production.

## History and progress follow-up

- [ ] Therapist and patient review Progress in both languages, including exercise-version/side/date filters and patient selection. Check UTC date wording and clinical terminology comprehension.
- [ ] Review separate prescription charts against de-identified reference records. Check original targets, limited/invalid/interrupted gaps, tracking quality and units, and verify that estimates are not interpreted as clinical improvement.
- [ ] Check chart descriptions, filter labels, session cards, large fonts and load-older controls with TalkBack on the supported physical phones. Automated emulator rendering does not establish physical accessibility or clinical usefulness.

## Sprint 4 follow-up

- [ ] Reproduce the reported non-incrementing repetitions on the user's actual phone: record APK/build, selected exercise/side, preview versus Recording status, consent/Start action, tracking message, observed angle sequence and targets. Automated synthetic tests do not establish the specific cause of this physical-device report. Use `docs/operations/LIVE-ASSESSMENT-TROUBLESHOOTING.md` and keep the result unexecuted until observed.

- [ ] On physical phones, verify therapist-selected shoulder/elbow/wrist/hip/knee/ankle rings on each prescribed side, including mirror/rotation, low confidence and occlusion. Confirm users understand the distinction between the visual focus and the exercise joint actually measured. These focus options do not establish additional supported exercise algorithms.

- [ ] Review the administrator workspace on physical phones: account enable/disable, grant/revoke staff, link/revoke and catalogue version publication. Confirm identity/custody for the initial trusted admin; never create admin access through signup metadata.
- [ ] On physical phones in both languages, review the redesigned administrator workspace (2026-11-04): overview counts and attention items, directory search and filters, account ID copy, role switches, link pickers (including pasted IDs), catalogue editor counters and the activity feed. Have a Filipino speaker review the new administrator wording, and check TalkBack on the role switches, chips and confirmation dialogs. Emulator evidence only is recorded in `ADMIN-WORKSPACE-REDESIGN.md`.
- [ ] Review all English/Filipino terminology with the therapist and representative phone users. Automated resource/format parity, contrast calculations and a double-font emulator test do not establish human comprehension or TalkBack usability.
- [ ] Measure task completion, setup mistakes and feedback comprehension for assigned exercise start/finish, history review and recovery. Record participants, protocol and observed difficulties without identifying patient images.
- [ ] Exercise severe-heat pause/cooling/retry and longer sessions on both physical device classes. Bounded synthetic 30-minute diagnostics and simulated movement tests do not measure phone memory, camera accuracy, battery or thermal performance.
- [ ] Complete the owner-dependent items in `docs/operations/PRODUCTION-READINESS.md`: account verification/testing schedule, signing custody, actual retention/backup expiry, privacy notice/deletion URL, model distribution terms and production support ownership.
- [ ] Before Play release, upgrade the tested target/compile SDK tuple for current API-36 submission requirements and verify native 16 KB page compatibility. Preparation documentation does not satisfy these S5 release checks.

## Motion arc redesign follow-up (2026-11-05)

- [ ] On both physical phone classes, check that repetition, start, copy and save haptics are noticeable but not startling, and that a counted repetition is felt during movement. Emulator runs cannot exercise vibration.
- [ ] Have therapists drag the prescription range arc with real fingers: 5° snapping, 15° minimum span, accidental page scrolling, and parity with the typed angle fields. Check the arc and typed fields with TalkBack.
- [ ] Confirm that patients and therapists discover pull-to-refresh, or use the Refresh button, on Home, Exercises, Patients, Progress and Profile. Check that the dark session stage and its light status-bar icons restore correctly after leaving the camera.
- [ ] Have a Filipino speaker review the new copy (greeting, Today card, weekly strip, copy code, show/hide details, drag help, counting heading). Have a therapist confirm the Today card and "of 7 days" weekly wording do not imply adherence targets. Evidence so far is emulator-only: `MOTION-ARC-REDESIGN.md`.

## Assignment delivery and action toasts follow-up (2026-11-05)

- [ ] On two physical phones, keep a patient signed in on Home or Exercises while a therapist publishes. Confirm the exercise and its toast arrive within about 30 seconds, and again after leaving and reopening the app. Repeat on mobile data and with the network off then on. Emulator evidence only: `ASSIGNMENT-DELIVERY-AND-TOASTS.md`.
- [ ] Check that all toasts stay readable for their full 5 seconds with representative users, including the two-line messages at large font sizes, and that TalkBack announces them. Check that TalkBack reaches the close button and that users understand the time bar. Decide with those users whether 5 seconds is long enough for people who read slowly, because a toast cannot be paused.
- [ ] Have a Filipino speaker review the new `toast_*` strings and the revised `ui_prescription_published` text.
- [ ] Exercise the session start, pause, save and upload toasts on a physical phone with a real person in frame, and confirm they do not obscure guidance during movement. Automated checks used synthetic landmarks.

## Assigned camera rules follow-up (2026-11-05)

- [ ] On a physical phone with a real person in frame, run an assigned exercise through Start, finish, "Check camera again" and "New session", and confirm the camera shows Prescribed throughout and the results reach the therapist. Automated checks used synthetic landmarks. Evidence scope: [assigned camera rules](ASSIGNED-CAMERA-RULES.md).
- [ ] Have a therapist confirm that Camera check opening on the assignment is acceptable, since consent and Start there record a real assigned session.
- [ ] Have a Filipino speaker review the revised `use_cached_prescription` text.

## Custom exercises follow-up (2026-11-05)

- [ ] On a physical phone with a real person in frame, run a custom exercise for each of the six joints and compare the angle with a goniometer. Wrist and ankle use finger and foot landmarks that have had no real-person check. Evidence scope: [custom exercises](CUSTOM-EXERCISES.md).
- [ ] Have a therapist try the form and confirm the joint choices, the angle starting points and the upright-only limit are understood.
- [ ] Have a therapist decide whether movements that work toward straight, such as seated knee extension, need a direction setting. Today the hold and guidance fall at the bent end.
- [ ] Decide whether therapist-written exercises need review before patient use. They currently reach a patient without one.
- [ ] Have a Filipino speaker review the new `custom_*` and `toast_exercise_*` strings.

## One sign-in page follow-up (2026-11-05)

- [ ] On a physical phone, sign in as a patient, a therapist and an administrator and confirm each reaches the right workspace. Evidence scope: [one sign-in](ONE-SIGN-IN.md).
- [ ] Run `CameraLifecycleTest` on a device with a working camera. It cannot pass on the current emulator, which reports no cameras.
- [ ] Have a Filipino speaker review the revised `auth_sign_in_description` text.

## Web foundation follow-up (2026-11-05)

- [ ] Have the project owner review the web designs at `/design` and approve them, or list changes, before S7 feature screens start. Evidence scope: [web foundation](WEB-FOUNDATION.md).
- [ ] Have a therapist and an administrator try the prototype and confirm the screens match how they work. Have a therapist confirm the home fan reads clearly and implies no score.
- [ ] Have a Filipino speaker review the web text in `web/src/locales/fil.json`. Most of it comes from Android, but the sign-in, idle, home and assignment text is new.
- [ ] Check the motion on a typical clinic computer. The 60 frames per second result came from a development machine.

## Therapist web workspace follow-up (2026-11-05)

- [ ] In the browser, invite a patient, create a custom exercise and assign it. On a physical phone, run it as that patient, then review the result and its charts in the browser. The automated check stops at Android's decoder. Evidence scope: [therapist web workspace](WEB-THERAPIST.md).
- [ ] Have a therapist work through a normal day in the web workspace and confirm it fits how they work, including the editor's steps and the wording on the patient cards.
- [ ] Have a Filipino speaker review the new web text in `web/src/locales/fil.json`, including the custom exercise, version and removed exercise messages.
- [ ] Try the patient list and assignment editor with a screen reader. The automated checks cover keyboard use and the axe rules, not a person listening to the pages.

## Administrator workspace and staff profile follow-up (2026-11-05)

- [ ] Perform every administrator task side by side in Android and the browser, and compare the results and audit records. Evidence scope: [administrator workspace](WEB-ADMIN-PROFILE.md).
- [ ] On the hosted project, crop and upload a staff photo from desktop Chrome, Firefox and Safari (Safari may store JPEG instead of WebP), and from a phone browser with a touch pinch, and confirm it appears across the app. The automated test uses local Storage in Chromium.
- [ ] Have an administrator try the workspace and confirm it fits how they work.
- [ ] Have a Filipino speaker review the new administrator and profile text in `web/src/locales/fil.json`.

## Continuous integration follow-up (2026-11-05)

- [ ] If GitHub Actions becomes available, confirm that Web checks, Android checks and Database checks pass in full, including `scripts/check_admin_parity.py` and the longer limit in `no sideways page scroll`. Until then these run locally only. The owner deferred this because the account is on GitHub's free tier.

## Exercise guide follow-up (2026-11-05)

- [ ] Have a therapist watch the guide for every joint, seated and standing, and confirm each movement is safe and correct to show patients. Evidence scope: [exercise guide](EXERCISE-GUIDE.md).
- [ ] On a physical phone with animations on, confirm the guide moves smoothly on the patient exercise list, where several can play at once.
- [ ] Try the guide with TalkBack, and have a Filipino speaker review its spoken description.

## Booking and scheduling follow-up (2026-11-06)

Evidence scope: [booking implementation](BOOKING-IMPLEMENTATION.md).

- [x] On a spare emulator, run `scripts/test_role_routing.py` and confirm a Scheduler sees the note that scheduling is on the web, with no clinical tabs. Passed on 2026-11-06 on an API 35 emulator, 3 runs of 3 on the final build. It clears app data, so do not use a working emulator.
- [ ] On a physical phone, book, follow and cancel a session at large text sizes and with TalkBack. Check the date cells, which are narrower than 48 dp on a small screen.
- [ ] On a physical phone, run the S9 demo in one sitting: grant the Scheduler role, request a session on the web and on Android, confirm one request and reject another in the Scheduler table, and show two requests racing for the last place. Each step has passed in automated runs, but not as one sitting on a phone.
- [ ] On a physical phone, read My Schedule as a patient and as a therapist at large text sizes and with TalkBack. Check that a date reads its session count, and that an unlinked patient's card offers no record.
- [ ] On a physical phone, read notifications at large text sizes and with TalkBack, including that an unread one is announced as unread.
- [ ] On a physical phone's browser, walk through the patient workspace: home, exercises, progress, profile, and the suggestion to use the app.
- [ ] Once the app has a public address, set `VITE_ANDROID_APP_URL` and confirm the store link and QR code open it on a phone.
- [ ] On a phone with a working camera, withdraw consent on the web, then record a session: confirm it asks again and the session uploads. `SessionStoreTest` covers the storage step and passes on an emulator, but the whole journey has not been run.
- [ ] On a hosted project, follow `docs/operations/NOTIFICATIONS.md` and confirm a real email reaches an inbox through Gmail on port 465. Local runs resolve the mail server by address, so this also proves the mail library can look up `smtp.gmail.com` from a hosted Edge Function.
- [ ] Add a session to a real calendar from an email, reschedule it, and confirm the calendar updates the same entry. Google Calendar and Apple Calendar treat downloaded files differently, so check both.
- [ ] Have a Filipino speaker review the booking and scheduling text in `web/src/locales/fil.json`, `android/app/src/main/res/values-fil/strings.xml` and `supabase/functions/_shared/email.ts`.
- [ ] On a physical phone, join a waitlist for a full time, watch the place open from a second account, and book it from My bookings. It passed on an emulator against the local backend; a real phone and a real network have not been tried.
- [ ] On a physical phone, move a session from My bookings, and check that a date with no free time still reads clearly at large text sizes and with TalkBack.
- [ ] On a physical phone, mark a session attended, correct it to a no-show, and check the two marks read clearly at large text sizes and with TalkBack. It passed on an emulator against the local backend.
- [ ] Sign up on the web with a real inbox, on a hosted project, and confirm the code arrives and works. Browser tests hold back the send, because local Auth sends through a real mail account.
- [ ] Have a Filipino speaker review `web/src/locales/landing.fil.json`.
- [ ] With the owner's Firebase project and credentials, follow `docs/operations/NOTIFICATIONS.md`, and confirm a real push reaches a real phone, that tapping it opens Notifications, and that a lock screen hides its text. Tests so far use a stub FCM server, and no real token has ever been issued.
- [ ] On a hosted project, apply migrations `202611060001` to `202611060020`, deploy `notification-dispatch` and `booking-calendar`, set the secrets in `docs/operations/NOTIFICATIONS.md`, and confirm the three scheduled jobs run. Everything so far ran on the local stack.
- [ ] Before opening booking to patients, enter the center's real name, address and capacity in the Calendar settings, because the seeded values are placeholders.
- [ ] Have the deployment owner approve retention for booking data and review what passes through Gmail and Google. `docs/operations/DATA-LIFECYCLE.md` lists it.
- [ ] Have a Scheduler run a real week on a large screen: decide requests, resolve a closure, book a weekly course and export the schedule. Nobody who does this work has used it yet.
- [ ] With local Auth pointed at a mail catcher rather than real SMTP, run `python scripts/test_local_auth.py`. It refuses to run against real SMTP, which is how the local stack is set up, so the final regression did not run it.

## Sign-up email, repetition coach, voice and timing words (2026-11-08)

Evidence scope: [repetition coach and timing](REPETITION-COACH-AND-TIMING.md) and the hosted section of [Auth email](AUTH-EMAIL-IMPLEMENTATION.md). Issues #94 to #97. Use an inbox you own, and never run the synthetic email suites against the hosted project.

- [ ] #94: On https://motivance.vercel.app, sign up with an inbox you own. Confirm the email shows a 6-digit code and no link, check Spam, enter the code, and confirm you land in the app instead of staying on the code screen.
- [ ] #94: Repeat the sign-up on Android with `android/.env` pointing at the hosted project.
- [ ] #94: Reset a password on the web and on Android. Confirm the code arrives and works, the old password fails and the new one signs in.
- [ ] #94: On both apps, send a new code, enter a wrong code, and enter a code more than 10 minutes old. Confirm each message is clear.
- [ ] #94: Decide the hosted email rate limit before wider sign-up. It is still 2 emails per hour for the whole project.
- [ ] #95: On the reporter's phone, repeat the session that did not count. Record the build, device, exercise and side, target angle, the coach's step, and any Not counted reason. Confirm a full start, reach, hold and return cycle increases the count.
- [ ] #95: From the exercise position, check the coach can be read at a distance, at the largest font size and with TalkBack.
- [ ] #95: Have a therapist review whether the default thresholds suit the intended patients, for example the 20° start for elbow flexion. No threshold was changed.
- [ ] #96: On physical phones, check the voice in English and in Filipino. On a phone without a Filipino voice, confirm the English phrase plays. On a phone without any voice, confirm a tone plays.
- [ ] #96: Confirm media volume controls the voice, phrases never overlap when repetitions come quickly, camera FPS in the debug diagnostics does not drop while it speaks, and Voice off is still off after restarting the app.
- [ ] #96: With TalkBack on, check the voice and the coach's announcements can still be followed.
- [ ] #96 and #97: Have a Filipino speaker review the spoken phrases (`cue_*`), the coach (`coach_*`) and the timing text in `values-fil/strings.xml` and `web/src/locales/fil.json`.
- [ ] #97: Have a therapist review the timing wording in the Android and web assignment editors and on the patient's camera screen.
- [ ] #97: At the largest font size on a small phone, check the timing panel, its field help and the coach wrap without clipping.

## Verified sign-up and email logo (2026-11-08)

Engineering evidence is in [VERIFIED-SIGNUP.md](VERIFIED-SIGNUP.md). None of these checks has been run.

- [ ] With an inbox you own, sign up on the hosted project from Android and from the web. Before entering the code, confirm the account is not in the admin directory. After entering it, confirm the patient appears with their details.
- [ ] Wait more than ten minutes without entering the code. Confirm the old code is refused with the "sign up again" message, and that signing up again with the same email and username works.
- [ ] In Gmail on the web, in the Gmail Android app and in one other mail app, check the logo shows beside the name in both emails, in light and dark mode. With images turned off, check the header still reads Motivance.
- [ ] Have a Filipino speaker review the new sign-up wording in `supabase/templates/confirmation.html`, `auth_confirm_description` and `auth_signup_code_expired` in `values-fil/strings.xml`, and `codeDetail` and `codeExpired` in `web/src/locales/landing.fil.json`.

## Both-sides sets and a time per side (2026-11-11)

Engineering evidence is in [BOTH-SIDES-SETS.md](BOTH-SIDES-SETS.md). None of these checks has been run.

- [ ] On a physical phone, run a both-sides plan with a short time per side in English and in Filipino. Confirm the time left counts down only while measuring, stops while paused, and the side ends when it reaches 0:00, even after the target.
- [ ] Confirm the voice says the target was reached once, then announces the next side with the exercise name, and the countdown starts only after the announcement. With Voice off, confirm the countdown starts straight away. On a phone with no voice, confirm tones play instead.
- [ ] During the countdown, press Pause, wait, then press Start. Confirm the right side starts only then. Leave the app during the countdown and return: confirm it is paused.
- [ ] Check whether a patient can turn or reposition for the right side within 5 seconds, and whether the "step into view" message helps when tracking is not ready.
- [ ] Confirm the results screen lists each side's repetitions, range and time, and that both sides reach the therapist's history and progress as separate Left and Right sessions.
- [ ] Have a therapist review the flow, the 1:00 default and 15-second steps, the 5-second countdown, and whether right-side framing needs extra guidance.
- [ ] Have a Filipino speaker review `both_sides`, `ui_*time*`, `cue_target_keep_going`, `cue_side_done`, `cue_go`, `cue_set_complete` and `set_*` in `values-fil/strings.xml`, and `common.bilateral`, `assign.time*` and `record.time*` in `web/src/locales/fil.json`.

## Avatars and notifications (2026-11-13)

Engineering evidence is in [AVATARS-AND-NOTIFICATIONS.md](AVATARS-AND-NOTIFICATIONS.md). None of these checks has been run.

- [ ] With the owner's approval, apply `202611130001_avatars_everywhere.sql` and `202611130002_care_and_exercise_notifications.sql` to the hosted project, deploy `notification-dispatch`, and redeploy the web app. Confirm `practice-reminders` and `inactivity-alerts` appear in `cron.job`.
- [ ] Create the Motivance Firebase project and fill in the values in [NOTIFICATIONS.md](../operations/NOTIFICATIONS.md#push-notifications). On a physical phone signed in as a patient, have a therapist publish an exercise. Confirm one push arrives for several exercises published together, and that tapping it opens Exercises.
- [ ] As a patient with a plan, turn on the daily reminder for a few minutes from now. Confirm it arrives once, in the right language, and not at all on a day a session was done, including one done offline that has not uploaded.
- [ ] As a therapist, confirm a patient's finished session and a 3-day quiet stretch each push once, and that tapping opens that patient. Turn Finished sessions off on Profile and confirm the next one reaches the bell but not the phone.
- [ ] Link and unlink a patient by invitation and as an administrator. Confirm each side hears only what they did not do themselves.
- [ ] In the phone's settings for Motivance, confirm each group is its own channel, and that the lock screen shows only "You have an update" for the new kinds.
- [ ] On the hosted project, give a therapist, a patient and an administrator real photos. Confirm the photos appear in both apps on bookings, schedules, the Scheduler's requests and calendar, the bell, and the administrator links and activity, and that a removed photo goes from all of them.
- [ ] Confirm a Scheduler still sees no clinical data, and a patient sees only their own therapist's photo.
- [ ] At the largest font size on a small phone and with TalkBack, check the Notifications card, its time picker and the bell rows with faces.
- [ ] Have a Filipino speaker review `notification_*`, `push_channel_*` and `notification_settings_*` in `values-fil/strings.xml`, the new `notifications.*` lines in `web/src/locales/booking.fil.json`, and the Filipino lines in `supabase/functions/_shared/push_text.ts`.
- [ ] Have a therapist review whether 3 quiet days is the right inactivity threshold, and whether a push per finished session is useful or too frequent.

## Progress summary and landing page (2026-11-15)

Engineering evidence is in [PROGRESS-SUMMARY-AND-LANDING.md](PROGRESS-SUMMARY-AND-LANDING.md). None of these checks has been run.

- [ ] On an emulator or phone, run `ResultsDashboardTest`, then open Progress as a patient and as a therapist. Confirm the four-week card, the day strip, each plan's latest, best and change, and the labelled charts read well at the largest font size and with TalkBack.
- [ ] On a phone set to Philippine time, finish a session before 8:00 AM. Confirm both apps show it on the same day, and that a date filter for that day finds it in both.
- [ ] Compare one patient's four-week card on Android and on the web. The sessions, active days, days in a row and last session must match.
- [ ] Have a therapist review whether 7 quiet days is the right point for the caution, whether 3 unusable sessions in 10 is the right point for the camera prompt, and whether "change since the first session" could be read as clinical improvement.
- [ ] Have a patient read the "Your last 4 weeks" card and say what each number means to them.
- [ ] Have a Filipino speaker review `activity_*`, `history_latest`, `history_best`, `history_change*`, `history_tracking*`, `history_rom_value` and `history_rep_value` in `values-fil/strings.xml`, the new `progress.*` lines in `web/src/locales/fil.json`, and the new `landing.*` lines in `web/src/locales/landing.fil.json`.
- [ ] Redeploy the web app so the hosted landing page and Progress pages pick this up. No database change is needed.

## Care chat (started 2026-11-15)

Engineering evidence is in [CARE-CHAT.md](CARE-CHAT.md). None of these checks has been run.

- [ ] Redeploy the web app, then sign in on the live site as a linked therapist and patient in two browsers. Confirm a message arrives live in both directions, the unread count appears and clears, and "Reconnecting" shows when one browser's network is turned off.
- [ ] On a real phone browser as a patient, open Messages, write with the on-screen keyboard and confirm the composer stays visible above it.
- [ ] Have a therapist review the emergency line shown to patients (`chat.urgentSelf`) and the closed-conversation wording, and say whether a patient should keep reading a conversation after the link ends.
- [ ] Have a Filipino speaker review the `chat.*`, `nav.messages*` and `errors.chat*` lines in `web/src/locales/fil.json`.
- [ ] With a screen reader, confirm a new message is announced once and that the conversation list reads the unread count.
- [ ] On an emulator or phone, run `ConversationScreenTest`, then sign in as a patient and as a therapist on two phones (or a phone and the web). Confirm a message arrives live both ways, "Seen" appears, and the unread count beside the bell matches the web.
- [ ] On a phone, turn on airplane mode, write two messages, close the app, turn airplane mode off and open the app. Confirm both arrive once, in order.
- [ ] On a phone, leave the app in the background for several minutes, have the other person write, then return. Confirm the message is there without pulling to refresh, and that "Reconnecting" clears.
- [ ] At the largest font size on a small phone, with the keyboard open, confirm the box to write in and the Send button stay visible, and that TalkBack reads each message as "You said" or "They said".
- [ ] Sign out with a message still waiting. Confirm it is gone after signing in again, and was never sent.
- [ ] Have a therapist review the messages agreement (`chat.agreement.*` on the web, `chat_agreement_*` on Android), especially the emergency line, and whether turning messages off should leave old messages readable to the therapist.
- [ ] Have the deployment owner confirm how long messages are kept under the retention policy, and try `export_patient_chat` and `erase_patient_chat` on a test account in the protected environment before answering a real request.
- [ ] `202611150003_chat_media.sql` is on the hosted project. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the operator, and schedule `python scripts/cleanup_chat_media.py --target hosted --apply` daily. Check `--usage` against the free plan's 1 GB after the first weeks.
- [ ] On a physical Android phone, send a photo from the gallery, take a photo, and record a 45-second video. Confirm each is shrunk (the video to its first 30 seconds at 480p), shows a progress line while preparing, arrives on the web, and opens. Confirm the camera permission is asked only the first time, and the gallery asks none.
- [ ] On the phone, open a photo, then make it expire (or wait 15 days on a test account). Confirm the phone still shows its copy with the note, and the web says it expired. Sign out and back in and confirm the copies are gone.
- [ ] On Safari (Mac or iPhone), send a video from the web. Confirm it is prepared as MP4 and plays on Android.
- [ ] Have a therapist review agreement point 5 and whether 20 videos per conversation in 30 days is enough.
- [ ] Have a Filipino speaker review the `chat_media_*`, `chat_agreement_point5`, `chat_agreement_media_*` and `chat_error_media_*` strings on Android and the `chat.media.*`, `chat.agreement.point5` and `chat.agreement.media*` lines on the web.
- [ ] Once Firebase is set up and `notification-dispatch` is redeployed with the new `_shared/push.ts` and `_shared/push_text.ts`: with the app closed, have the other person send three messages quickly. Confirm one notification arrives, says only who wrote, shows "You have an update" on the lock screen, and opens the conversation when tapped. With the conversation open on screen, confirm nothing arrives. Turn off Messages on Profile, and separately mute the conversation, and confirm each stops the push but not the bell.
- [ ] Have a Filipino speaker review `notification_chat_message`, `notification_settings_messages*`, `push_channel_messages` and `chat_*mute*` on Android, `notifications.chat_message` and `chat.mute*` on the web, and `chat_message` in `supabase/functions/_shared/push_text.ts`.
- [ ] On a phone and on the web, share progress from Progress and send a plan from a patient's page; confirm the cards show the same figures and open the right page. As a therapist on a phone, schedule a message with the date and time picker, remove one, and confirm the other arrives at its time.
- [ ] Have a therapist review whether reminder and finished-session lines belong in the conversation, and the 60-day and 50-message limits for scheduling.
- [ ] Have a Filipino speaker review `chat_cards_*`, `chat_lines_*` and `chat_schedule_*` on Android and `chat.cards.*`, `chat.lines.*` and `chat.schedule.*` on the web.
- [ ] Have a Filipino speaker review the `chat_*`, `nav_messages` and `messages_unread_count` strings and the two `chat_*` plurals in `values-fil/strings.xml`.

## Session video (#114, 2026-11-15)

- [ ] On a phone, turn on Record this session, accept the agreement, and do a both-sides set. Confirm one video appears in the gallery's Motivance album with the skeleton, angle and caption drawn on it, mirrored like the screen for the front camera.
- [ ] With recording on, compare the frame rate and the repetition count with a session with recording off; both must stay within the performance policy.
- [ ] From the result, Watch, Send in chat (check the therapist receives a resized video), and Delete (check it leaves the gallery). After a reinstall, delete an older video and confirm the phone asks first.
- [ ] With recording off, confirm no file appears anywhere. Sign out and confirm the gallery video stays.
- [ ] On Android 9 or older, confirm the storage permission is asked and the video is saved.
- [ ] Have a therapist and the owner review the agreement wording; have a Filipino speaker review `video_*` and the reworded privacy lines on Android and the landing page.

## Care chat rollout (#112, 2026-11-15)

- [ ] Rerun every web browser test in one run with one worker; on 2026-11-15 it was stopped for low memory.
- [ ] After the owner approves, redeploy `notification-dispatch` and the web app, schedule the media cleanup, and release the Android build, in the order in `docs/operations/CARE-CHAT-ROLLOUT.md`.
- [ ] On hosted with real accounts, run the after-rollout checks in that file: live delivery on the web and a phone, a photo and a video, the cleanup, a push that opens its conversation, and a scheduled message.
- [ ] With a therapist who has many patients, confirm the Messages list opens quickly on a phone over mobile data.

## Booking reasons and session cards (2026-11-17)

- [ ] On a physical phone, in both languages, book a session as a patient: the request waits for a reason for the visit and says why, and the reason then shows on the booking card, on My Schedule once confirmed, and on the assigned therapist's schedule. Book an opened waitlist place the same way, through its dialog.
- [ ] On phones of different widths and at the largest text size, check that the patient and therapist cards stack when narrow and sit side by side when there is room, that long names wrap, and that TalkBack reads each card as one item.
- [ ] With representative patients, review the reason prompt's wording: it should invite a short description without asking for more health detail than the center needs. Review with the deployment owner whether it needs mention in the privacy agreement.

## Administrator backend status (2026-11-17)

- [ ] On a physical phone and a tablet, as an administrator, open the overview in both languages. Confirm the storage meters, health list and four daily charts read clearly at the default and largest text sizes, that TalkBack reads each meter and each chart's days, and that the section cards come after the charts.
- [ ] On the hosted project, compare the overview's database and file storage figures with the Supabase dashboard's usage page. If the project is not on the Free plan, update `backend_plan` first (`docs/operations/BACKEND-STATUS.md`).

## Exercise schedules (#124, started 2026-11-17)

- [ ] With a therapist, on a physical phone and on the web, in both languages: create a schedule with a rest weekday and a rest date, add two exercises to it, change its end date, remove one exercise and end the schedule. Confirm the day counts, the "today" labels and the confirmations read clearly, and that the date pickers only offer days that can be chosen.
- [ ] On phones of different widths and at the largest text size, check that the schedule cards, weekday chips and rest-date chips wrap without clipping, and that TalkBack reads each weekday chip by its full name and says whether it is chosen.
- [ ] With a therapist, review whether "exercise day", "rest day" and "every-day exercise" match how the center talks about home programmes, in English and Filipino.
- [ ] On a physical phone as a patient: finish an exercise with the phone offline and confirm it leaves today's list straight away and does not come back once the upload goes through. Check a rest day, the day after the last exercise day, and a day just after midnight in Manila with the phone set to another time zone.
- [ ] With a reminder time set, confirm the daily reminder arrives on an exercise day with something left to do, and not on a rest day or after everything is done.
- [ ] On the hosted project with real push, leave a scheduled exercise undone and confirm the therapist's phone shows "Missed exercises" the next morning, in both languages, and that turning off "Missed exercise days" stops the push but keeps the bell row.
- [ ] With a therapist, review whether one notification per patient and day is the right amount, and whether the record's list of missed days helps follow up.

## Finish celebration (#130, 2026-11-17)

- [ ] On physical phones, in both languages, finish a session at, above and below the target. Confirm the tune and the line are heard at a comfortable media volume, that nothing plays with "Finish sound" off or with the phone's media volume at zero, and that the result page follows after about 3.5 seconds or on a tap.
- [ ] Finish the last exercise due today and confirm both the screen and the voice say so. Finish one that is not the last and confirm they do not.
- [ ] With representative patients, ask whether the moment feels encouraging rather than in the way, and whether "Good effort" reads as kind when the target was not reached.

## Session videos shared with the therapist (#129, 2026-11-18)

- [ ] On a physical phone with a real recorded session of a few minutes, share it with the therapist. Time how long making it smaller and sending take on mobile data and on Wi-Fi, and confirm the therapist can watch it on Android and on the web, and the patient in their history on both.
- [ ] Stop sharing from the history and confirm the therapist can no longer open it. Run `python scripts/cleanup_chat_media.py --target hosted` after 15 days, or after stopping, and confirm the file is gone from Storage while the phone's gallery copy remains.
- [ ] Review the reworded consent, sign-up and landing text, and the sharing explanation, in English and Filipino, with the deployment owner, and decide whether the privacy agreement needs a new version for sharing.
- [ ] Owner decision still open: one choice per video (built) or a standing setting that shares every recorded video.

## Camera exercise on the web (#142, started 2026-11-19)

- [ ] #134: Record one exercise session as a video file, then run it through Android and through the web (Chrome's fake camera can play a `.y4m` or `.mjpeg` file). Confirm both find the same people and landmarks per frame within a small tolerance, and that the counts and ranges match. No recording of a person exists in the repository yet, so this was not run.
- [ ] #134: On real computers with and without a graphics chip, and in Chrome, Edge, Firefox and Safari, open the camera check and record the diagnostics line (FPS, p95 latency, graphics chip or processor). Compare with the provisional median ≤150 ms and p95 ≤250 ms gate. Headless Chromium only reached about 2 FPS, because it draws graphics in software.
- [ ] #134: On Chrome for Android and Safari on an iPhone, open the camera check and confirm tracking starts, uses the graphics chip where it can, and pauses when the tab is put in the background.
- [ ] #136: In a real browser, block the camera for the site, open the camera check and confirm the blocked message appears. Then allow it from the address bar and confirm the camera starts without a reload. Headless Chromium has no permission prompt, so the browser test simulates the browser's answers.
- [ ] #136: Stand in front of a webcam and a phone in a browser, and confirm the skeleton, the elbow protractor and the angle follow the body without trailing, mirrored on a front camera, at phone and desktop width. Check that the screen reader reads the quality message and the repetitions without repeating every frame.

- [ ] #137: As a patient on a laptop and on a phone browser, do a prescribed exercise from Exercises: allow saving, start, pause and resume, finish. Confirm the count and range look right, the session appears in history and progress on the web and on Android, and the exercise leaves today's list on both.
- [ ] #137: Do a both-sides set with a time per side in the browser. Confirm the left side ends on time or at the target, the countdown reads clearly and can be paused, and both sides appear in history.
- [ ] #137: Switch off the network before finishing, finish, and confirm the result says it is not saved and offers Try again. Then reconnect, try again, and confirm the session is saved once.
- [ ] #137: Apply `202611200001_session_client.sql` to the hosted project, then check that new phone sessions record `android` and web sessions record `web`.
- [ ] #138: In Chrome, Edge, Safari and Firefox on a laptop, and in a phone browser, run a session with the voice on. Note the camera FPS in diagnostics with the voice off, then with it on during quick repetitions. Confirm speaking does not lower it, and that phrases never overlap.
- [ ] #138: Switch the app to Filipino and confirm the browser speaks Filipino where it has a Filipino voice. Where it has none, confirm it speaks English, as Android does, and that a browser with no voice at all shows the cues as text.
- [ ] #138: Listen to the finish tune and the finish line on laptop speakers and a phone, at both the target and short of it, and on the day's last exercise. Confirm sound off stays off after a reload.
- [ ] #138: Turn on the system's reduce-motion setting and confirm the guide holds the target position and the celebration does not pop. Ask a therapist to compare each library exercise's web guide with Android's.
- [ ] #139: In Chrome or Edge (`MediaRecorder` MP4), in Firefox (WebCodecs and Mediabunny) and in Safari on a Mac and an iPhone, record a session. Confirm the video plays, shows the skeleton, angle and caption, and downloads as an MP4. Note FPS in diagnostics with recording off and on, with real MediaPipe.
- [ ] #139: Record a session longer than five minutes, share it, and confirm the shared copy is 480p, ends at five minutes, and stays under 20 MB. Watch it as the therapist on the web and on Android, then stop sharing and confirm both lose access.
- [ ] #141: Run the web camera exercise on real laptops with and without a graphics chip, in current Chrome, Edge, Firefox and Safari on desktop, Chrome on an Android phone and Safari on an iPhone. For each, record FPS, median and p95 latency (diagnostics under the camera) and whether detection used the graphics chip. Compare with the provisional gate of median ≤150 ms and p95 ≤250 ms. The development laptop's headless spot check (17.3 FPS, median 35.5 ms, p95 43.7 ms) does not stand in for these.
- [ ] #141: Run one 15-minute web session on a laptop and on a phone browser. Watch FPS, latency, the tab's memory and the device's heat, and note any slow-camera warning or pause.
- [ ] #141: Record one real exercise session as a video, play it through Chrome's fake camera and through Android (`scripts/compare_recorded_exercise.py`, with the frames replaced), and compare counts and ranges. The recorded regression uses a drawn figure, so it shows the two apps agree, not that either is accurate on a real body.
- [ ] #141: Ask a therapist to compare web and phone results for the same patient movement, with both apps watching the same exercise, and to say whether the counts, ranges and coaching match.
- [ ] #149: On a real laptop, stand two and three metres from the screen in exercise mode. Confirm a patient can read the count and the instruction, sees each "Counted!" or "Not counted", and can use Space to pause and resume after walking up. Repeat in full screen, and on a phone browser propped up as a patient would.
- [ ] #139: Close the tab with an unsaved recording and confirm the browser asks first. On a shared computer, confirm the downloaded file is where the patient expects and can be deleted.

## Android offline exercise (#163, 2026-11-22)

- [ ] #160: On a physical phone, sign in as a patient, refresh exercises, then turn on airplane mode and wait more than an hour (or until the access token has expired). Force-stop and reopen the app. Confirm it opens the patient's Home with today's saved exercises, not the welcome screen, and that a session can be recorded and shows as waiting to upload.
- [ ] #160: Turn the connection back on. Confirm the sign-in renews without asking for the password, the queued session uploads once and appears once in the therapist's results.
- [ ] #161: Leave a phone offline for just under 72 hours after its last refresh and confirm today's exercises still start; after 72 hours confirm they show Expired with the "connect and refresh" text, and that one refresh online makes them usable again.
- [ ] #162: Offline, open Home and Exercises with TalkBack on. Confirm TalkBack reads "You're offline" and what still works, no error toast appears, and the saved exercises stay below the notice. Reconnect and confirm Retry clears the notice.

## Android full-screen camera (2026-11-22)

- [ ] On a physical phone, open an assigned exercise. Confirm the camera fills the screen and the overlays do not cover the measured joint while the patient stands where the setup asks. Open the controls, tick consent, start, and confirm the panel closes and Pause measurement appears beside the controls button. Repeat at twice the font size in Filipino and with TalkBack.

## Google sign-in (#166-#170, 2026-11-23)

Auth checks a Google ID token against Google's own signing keys, so automated tests stub Google's steps or make Auth's rows directly (`scripts/test_google_sign_in.py`, `web/tests/e2e/google-sign-in.spec.ts`, Android unit and Compose tests). None of these used a real Google account.

- [ ] #166: The owner creates the consent screen, the Web client and the two Android clients ([GOOGLE-SIGN-IN.md](../operations/GOOGLE-SIGN-IN.md)), fills `supabase/.env` and `android/.env`, restarts the local stack, and `configure_google_sign_in.py --target local` reads back the client ID.
- [ ] #166: On the local stack, a real Google sign-in from the debug app is accepted. A real Google ID token issued for a different client ID (for example the OAuth Playground's) is refused at `/auth/v1/token?grant_type=id_token`.
- [ ] #166: On the owner's instruction, `configure_google_sign_in.py --target hosted --apply` reads back the provider on, the Web client ID, the nonce check on, and `https://motivance.vercel.app/**` in the redirect list.
- [ ] #167: With a real Google account whose address already has a Motivance account (a patient, then a therapist), sign in with Google. Confirm no second account appears in the administrator's accounts, and the account keeps its roles, patients, plans, sessions and messages.
- [ ] #167: With a Google account that has no Motivance account, sign in. Confirm it becomes a patient, finishes its details and privacy agreement before Home, and that Profile offers *Set a password*; set one and sign in with it.
- [ ] #168 (after Android's button is turned on; it is hidden for now by the owner's instruction): On a physical phone (debug, then release build), tap Continue with Google: choose an account; cancel the picker; try with no Google account on the phone; try in airplane mode. Each gives its own message. Repeat at twice the font size in Filipino and with TalkBack.
- [ ] #168 (after Android's button is turned on): On a shared phone, sign in with one Google account, sign out, tap Continue with Google again, and confirm the picker asks which account rather than signing the first person back in.
- [ ] #169: After the owner's Vercel redeploy, sign in with a real Google account on the live site in Chrome, Edge, Firefox and Safari: existing account, new patient, cancelled Google page. Check the button with the keyboard and a screen reader, and in Filipino.

## Rejection reasons (#172, 2026-11-25)

Automated: `supabase/tests/rejection_reasons.test.sql`, the dispatcher's push and email tests (`web/tests/contract/push.test.ts`, `email.test.ts`), `web/tests/e2e/rejection-reasons.spec.ts`, Android `RejectionReasonTest` and `RejectedBookingTest`. No real email or push was sent.

- [ ] #172: After the owner applies `202611240001_rejection_reasons.sql` and redeploys `notification-dispatch`, reject a real request with a common reason and a note, and another with Other. On a physical Android phone, read both pushes on the lock screen and in the shade, in English and in Filipino, including one long reason cut short. Open the real emails in Gmail on a phone and on a computer.
- [ ] #172: On the phone, open the rejected booking at twice the font size in Filipino and with TalkBack, tap Request another time, and confirm the reason for the visit is already written.

## Therapist Progress avatar (#174, 2026-11-25)

- [ ] #174: On a physical phone and in a browser, open therapist Progress with a patient who has a real profile photo and one who has none. Confirm the photo loads in the patient choice and the header, initials show otherwise, TalkBack and a screen reader read only the name, and tapping the header opens the patient's record.

## Recording and queued video uploads (#175, 2026-11-25)

Automated: Android `RecordPromptTest`, `VideoUploadQueueTest`, `SessionVideoSharingTest`, `AskToRecordTest` and the Compose `SessionVideoUploadTest`; web `prompt.test.ts`, `uploadQueue.test.ts`, `sessionVideos.test.ts` and `web/tests/e2e/session-video-upload.spec.ts` (the backend cut by Playwright; nothing sent outside the local stack); `supabase/tests/ask_to_record.test.sql`. The wording in English and Filipino is the starting point the owner asked for and is still open for their review.

- [ ] #175: On a physical phone, agree to recording, run a prescribed session, choose Upload video, turn on airplane mode before it finishes, close the app, restart the phone, reconnect, and confirm the video arrives once for the therapist with "Shared until" on the patient's card. Repeat with the session itself recorded offline, so the video waits for the result first.
- [ ] #175: On the phone, choose Not now at the first question, finish three prescribed sessions without recording and confirm the question returns once; choose Not now again and confirm it does not return before 30 days (by changing the phone's date on a test phone), then never again. Check the line under the switch and the finish-screen message at twice the font size in Filipino and with TalkBack.
- [ ] #175: In Chrome and Edge, record a real session, choose Upload video, turn the network off in the operating system, reload, close the tab, reopen Motivance online and confirm the upload finishes by itself. On a shared computer, sign out with a video waiting and confirm the warning and that it is gone afterwards.
- [ ] #175: As a therapist, confirm "Ask to record" appears only for a patient with messages on and no video ever shared, that the message reads well in both languages, and that it disappears once sent.
- [ ] #175: The owner reviews the encouraging wording (benefit line, finish-screen message, line under the switch, Ask to record message) in English and Filipino.

## Therapist colleagues (#173, 2026-11-25)

Automated: `supabase/tests/therapist_colleagues.test.sql`, `web/tests/e2e/colleagues.spec.ts`, Android `ColleagueViewModelTest`, `AdministrationViewModelTest`, `AdministrationRepositoryTest` and the Compose `ColleagueScreensTest` (English, and Filipino at twice the font size). No real therapist or patient took part.

- [ ] #173: A privacy review of the patient-facing wording ("Your therapist's colleagues" in Profile) and of whether the per-patient opt-in is a sufficient Data Privacy Act basis. The `system-purpose-v1` agreement still says only the connected therapist can view the details; decide whether it needs a new version that mentions the opt-in.
- [ ] #173: With two real therapists on phones and in browsers: invite, accept, open a colleague's patient who opted in, confirm it is read-only (no plan changes, schedule, messages, contact details) and that the shared videos play; end the link and confirm access stops. Ask whether the 30-minute window after opening suits how they work.
- [ ] #173: With a real patient, turn sharing on and off in Profile on Android and the web at twice the font size in Filipino and with TalkBack and a screen reader, and confirm the own therapist's "Colleagues who can see progress" updates.
- [ ] #173: As an administrator on Android and the web, link two therapists and end the link; confirm the activity feed records it.

## Before you start safety checklist (#181, 2026-11-30)

Automated: Android `SafetyCheckTest` and the Compose `BeforeYouStartTest` (English, and Filipino at twice the font size with 48 dp actions); web `safety.test.ts` and `web/tests/e2e/safety-check.spec.ts` (axe, English and Filipino, local stack only). Built on the owner's starting points, still open in #181: the patient may Continue anyway after the warning, it is asked each time the camera is opened for a prescribed exercise, and the answers are not recorded. This is not clinical validation.

- [ ] #181: A therapist reviews the three items, the warning and the Filipino wording, and in particular whether "My blood pressure is within a safe range" suits patients who cannot measure it at home.
- [ ] #181: On a physical phone at twice the font size in Filipino and with TalkBack, open a prescribed exercise, leave an item unchecked, and confirm the warning is read once with what is unchecked; try Rest for now, Message my therapist (with messages turned on, and confirm it is absent with them off) and Continue anyway. Repeat in airplane mode.
- [ ] #181: In a browser with a screen reader and keyboard only, do the same on the web.

## Demonstration model (#179, 2026-11-30)

Automated: `supabase/tests/guide_figure.test.sql`; Android `GuideFigureTest` and the Compose `GuideFigureCardTest` (English, and Filipino at twice the font size); web `draw.test.ts` (the same joints, range and limbs for both models across every exercise) and `web/tests/e2e/guide-figure.spec.ts` (local stack only). Built on the owner's starting points, still open in #179: the original drawing became the male model and is the default until the patient chooses (no first-time question), and the choice is kept on the account. The hosted database needs `202611300001_guide_figure.sql` before this reaches the live site.

- [ ] #179: A therapist looks at both models in every exercise, on a phone and in a browser, and confirms the demonstration still reads clearly and shows the same movement.
- [ ] #179: On a physical phone, choose Female in Profile with TalkBack at twice the font size in Filipino, confirm Home, the exercise list and the session show her, then open the web app on the same account and confirm it matches. Repeat the reverse, and check that the phone keeps the choice in airplane mode.
- [ ] #179: The owner reviews both drawings and the wording, and decides whether to ask patients the first time they open an exercise.

## 3D demonstration models on the web (#191, 2026-12-10)

Automated: web `body3d.test.ts` (every 3D joint lands where the flat drawing's rig puts it, for both models, every joint, side, posture and view, through the repetition; shoes on the floor; chair only when seated), `renderer.test.ts` (3D or the flat drawing per device; the frame watch ignores pauses and hidden tabs) and `web/tests/e2e/guide-3d.spec.ts` (the guide review page `/design/guides`: 3D drawn with the range arc over it, pause holds the picture, reduced motion holds the target, no WebGL and a stalling page both fall back to the flat drawing, software graphics choose the flat drawing). The test browser draws 3D in software, so frame rate on real hardware is not measured by any automated test. Android is #192. To force either picture on a device, set `localStorage['motivance.guideRenderer']` to `3d` or `2d`.

- [ ] #191: On a low-end Android phone in Chrome (2–4 GB of memory), open the patient's exercises and a session with the camera on: confirm the guide either draws smoothly in 3D or switches to the flat drawing, and that pose tracking still counts repetitions.
- [ ] #191: On a mid-range phone and a laptop, compare the 3D guide with the flat drawing (`motivance.guideRenderer` = `2d`) in every exercise, light and dark, and confirm the movement and range arc match.
- [ ] #191: A therapist looks at both 3D models in every exercise and confirms the demonstration reads clearly, including the side-on head bend and the seated knee and ankle.
- [ ] #191: The owner reviews the look of both 3D models.

## Realistic 3D models and sharp edges on the web (#194, 2026-12-10)

Automated: web `guide3d.test.ts` (both shipped models carry the skeleton and materials the page poses and dresses, under 6 MB; every limb bone is laid on its rig joint and points along the rig for every joint, side, view and posture), `body3d.test.ts`, `renderer.test.ts` (including very slow frames counted as slowness, not interruptions), and `web/tests/e2e/guide-3d.spec.ts` (adds: a model that cannot be fetched leaves the flat drawing). The models are generated by `npm run model:guides`; no third-party asset is used. Frame rate and edge quality on real screens are not measured by any automated test (the test browser draws in software).

- [ ] #194: The owner reviews both realistic models in every exercise, light and dark, on a standard laptop screen and a phone, and confirms the edges look smooth.
- [ ] #194: On a low-end Android phone, open the patient's exercises: note how long the models take to appear on mobile data, and confirm the guides either move smoothly or switch to the flat drawing within a few seconds.
- [ ] #194: A therapist confirms the realistic models demonstrate each exercise clearly, including the shoulder raise above the head, the seated knee and ankle, and the neck bend and tilt.

## Tagalog voice-over (#177, 2026-11-30)

Automated: `supabase/tests/voice_language.test.sql`; Android `NarrationTest` and the Compose `VoiceLanguageCardTest` (English, and Filipino at twice the font size); web `narration.test.ts` and `web/tests/e2e/voice-language.spec.ts` (stand-in browser voices with and without Tagalog; nothing spoken aloud). Built on the owner's starting points, still open in #177: device voices rather than recorded clips, the option labelled "Tagalog", the choice kept on the account, and instructions read only on Listen. Positioning guidance is checked by unit tests of its timing rules; no automated test hears it during a real camera session. The hosted database needs `202611300002_voice_language.sql` before this reaches the live site.

- [ ] #177: On a physical phone with Google's Filipino voice installed, choose Tagalog while the app is in English, run a prescribed session, and listen to Listen, the positioning guidance (step out of view, lean the trunk) and the repetition results. Repeat on a phone without a Tagalog voice: the card says so, Get a Tagalog voice opens the download, and everything is spoken in English meanwhile.
- [ ] #177: In Chrome and Edge on Windows and on a Mac, with and without a Filipino system voice, do the same on the web.
- [ ] #177: A native Tagalog speaker reviews every spoken line (cues, guidance messages, and the catalogue's Filipino instructions) as heard from the device voices, and the owner decides whether recorded clips are needed.
- [ ] #177: A therapist judges whether spoken guidance helps or distracts during a real session, and whether the 1.5 s and 10 s timings suit patients.

## Therapist demonstration videos (#178, 2026-11-30)

Automated: `supabase/tests/demo_videos.test.sql` (who can watch, limits, replace, remove, refusal); web `plan.test.ts` and `web/tests/e2e/demo-videos.spec.ts` (add, watch, a refusal, replace, remove, who sees it, Filipino; the browser's conversion stood in for), and a one-off check that the real Mediabunny conversion turns a 1920×1080 MP4 into 1280×720 with a still in Chromium; Android `DemoVideoTest`, the Compose `DemoVideosScreenTest` (Filipino at twice the font size) and `SessionVideoPrepareTest` (the real Transformer conversion at 720p on the emulator). Built on the owner's starting points, still open in #178: 2 minutes and 50 MB at 720p, kept on the phone only while uploading, no administrator or colleague access, and no mirroring. The patient's side, choosing the video or the animation, is #180. The hosted database needs `202611300003_demo_videos.sql`.

- [ ] #178: On a physical phone, as a therapist, record a demonstration in the app (the camera asked for the first time), and choose a long clip from the gallery; confirm both are made smaller, upload, play back from Watch, and that a clip over two minutes is cut. Replace one and remove one.
- [ ] #178: In Chrome, Edge and Safari, upload a phone video (portrait, with sound), a screen recording and a non-video file; confirm the conversion, the refusal wording and playback.
- [ ] #178: A privacy review of the notice ("Never show another patient") and of whether therapists need to confirm consent for anyone else filmed.
- [ ] #178: Run `python scripts/cleanup_chat_media.py --target hosted` after replacing a video and confirm the old files are removed.

## Demonstration source (#180, 2026-11-30)

Automated: `supabase/tests/demo_choices.test.sql`; web `source.test.ts` and `web/tests/e2e/demo-source.spec.ts` (a real one-second MP4 played from the private bucket, muted; choice remembered across reloads; a link that fails and a file that fails to load both fall back without retrying; removal hides the choice; Filipino); Android `DemoSourceTest`, `ExerciseDemoTest` and the Compose `DemoSourceCardTest` (a real device recording plays with its Sound button; a missing file falls back). Built on the owner's starting points, still open in #180: the choice is kept on the account, the video shows first, and the therapist cannot mark a recommended source. Android plays the video only with a connection; offline it shows the animation with the note. The hosted database needs `202611300004_demo_choices.sql`.

- [ ] #180: On a physical phone and in a browser, follow a real therapist video through a session, switch to the animated guide and back, then open the same exercise on the other app and confirm the choice matches. Turn the connection off and confirm the animation and the note, and that Start still works.
- [ ] #180: With TalkBack and a screen reader, confirm the choice reads as two options with the selected one announced, the video's Sound control is reachable, and nothing plays sound until asked.

## Built-in mild-stroke neck exercises (2026-12-06)

Automated: `supabase/tests/stroke_presets.test.sql`; the shared assessment cases `preset-20` and `preset-21` (`presetCasesCountOneRepetition`) and the neck cases; web `catalogue.test.ts`, `startingValues.test.ts`, `rig.test.ts`, `draw.test.ts` and `tests/e2e/suggested-targets.spec.ts`; Android `CustomExerciseJsonTest`, `StartingValuesTest`, `ExerciseGuideTest`, `GuideHeadTest` and `ExerciseNameTest`. See [stroke exercise presets](STROKE-EXERCISE-PRESETS.md). The hosted database needs `202612060001_stroke_exercise_presets.sql`. Presets 03 to 19 from the design are not built yet.

- [ ] Stroke presets: run the Compose `SuggestedTargetsEditorTest` on the Pixel 6 AVD or a phone (compiled, never run: no device was attached).
- [ ] Stroke presets: a therapist reviews every suggested value (range, repetitions, hold, lean, cycle times) and instruction for Seated chin to chest and Seated neck side tilt, and whether they suit mild-stroke patients.
- [ ] Stroke presets: a Filipino speaker reviews both Filipino names and instructions.
- [ ] Stroke presets: with a real camera, check both neck exercises on each side: whether the ear is found reliably side-on and facing, whether the facing upright neck really reads about 30°, and whether a slow repetition at the suggested targets counts once.
- [ ] Stroke presets: a patient-facing check that the animated head bend and tilt are understood, and the owner decides whether the range arc drawn across the face should move.

## Recording results

For each check record tester/date, app commit/version, device/OS, setup, expected/actual result and de-identified evidence. Store reports in `docs/validation/`. Keep private camera/participant images out of the public repository. Open corrective issues for failures and update sprint JSON with executed evidence; do not mark a deferred physical check as passed by substituting a unit test.
