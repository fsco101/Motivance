# Motivance implementation plan

Build an Android rehabilitation support application in Kotlin, with a feature-complete MVP by week 8 and a validated live pilot by week 10. The live camera view displays a skeleton, estimates joint angles and range of motion (ROM), counts repetitions and compares movement against therapist-defined prescriptions. The application supports professional review; supported measurements must pass a predeclared validation protocol. After the Android pilot, a TypeScript web workspace gives every role a browser version of their work, including, since the owner's decision of 2026-11-19, the camera exercise; see [Web workspace](#web-workspace).

Implementation instruction: therapist review and physical-device validation are deferred follow-up work, not blockers to implementing Sprints 2 and 3. The executable development catalogue supports elbow flexion and shoulder abduction, and therapists can add their own single-joint exercises ([custom exercises](validation/CUSTOM-EXERCISES.md)). Record later reference/device/therapist checks in [POST-IMPLEMENTATION-CHECKLIST.md](validation/POST-IMPLEMENTATION-CHECKLIST.md); do not represent deferred checks as executed clinical validation.

S3 now implements the connected workflow: password-independent patient invitations, scoped link revocation, immutable prescription publishing, cached assigned-session launch, durable WorkManager uploads with server idempotency, separate consent events, privacy requests and audit records. The supplied `android/app/MotivanceLogo.png` is preserved and copied into `res/drawable-nodpi/motivance_logo.png` for native headers and the adaptive launcher icon. See [S3 implementation](validation/SPRINT-03-IMPLEMENTATION.md) and [environment configuration](operations/ENVIRONMENT.md).

Email/password signup requires an emailed confirmation code, and the database creates the patient's profile, role and details only once that code is entered (`202611080001_verified_signup.sql`). Supabase Auth's pending record is deleted when its code expires. Recovery verifies a recovery code before setting a new password; the Android auth screen supports resending codes and localized invalid-code, unconfirmed-email, rate-limit and password-policy feedback. Supabase Auth owns delivery and token validation. Six-digit codes expire after ten minutes. Backend SMTP settings belong in ignored `supabase/.env` (public template `supabase/.env.example`), separate from public Android build configuration. The setup script supports local Docker and hosted Auth; Gmail TLS authentication and local Docker SMTP configuration have passed, while inbox delivery and hosted configuration remain pending. See [Auth email setup](operations/AUTH-EMAIL.md).

## Documentation and planning ownership

UI/UX basis: the Motivance "motion arc" design system in `docs/architecture/UI-UX.md` (2026-11-05). Per the user's instruction the Stitch prototype design is disregarded; `stitch_galawgo_rehabilitation_system_prototype/` was removed from the repository on 2026-11-05 at the user's direction and remains in git history only. Keep Motivance branding, native Compose components, readable contrast, 48dp or larger targets, English/Filipino resources and large-text layouts. Prototype content is sample data, never evidence of implemented or validated behavior.

The native role, dashboard, exercise/patient list, progress/profile, prescription-form and camera-flow layouts follow the supplied prototype. Authentication uses a shared navy/teal loading, sign-in, patient-signup and email-recovery design with localized status feedback, keyboard-aware scrolling and password visibility controls. Session restoration has an explicit loading state; no artificial startup delay or new authentication provider is added. S3 implements prescription writes and connected uploads. S4 adds patient-scoped history/charts, authenticated administration, bilingual language selection, lifecycle/performance hardening and release-preparation documentation. See `docs/architecture/UI-UX.md` for the current functional/visual boundary.

The workspace UI refinement centralizes cards, action buttons, loading notices, errors and empty states in `designsystem/ClinicalComponents.kt`, using the existing Compose dependencies. The shared theme owns typography, rounded shapes and navy/teal surface colors. Workspaces cap content width, reset scroll when changing destinations, expose parent-screen Back actions and give administrators a dedicated navigation destination. History filters, invitation creation and advanced prescription timing use disclosure controls; administration separates accounts, links and catalogue. ViewModel action identifiers drive operation-specific progress without synthetic delays; sync acknowledgement remains separate from scheduling. No database or dependency changes are required. See [workspace UI evidence](validation/WORKSPACE-UI-REFINEMENT.md).

The 2026-11-05 motion arc redesign replaces the navy/teal theme with logo-derived tokens, bundles the OFL Bricolage Grotesque display face as a resource (no new Gradle dependency), and adds shared interaction primitives (haptics, press feedback, animated disclosure, pull-to-refresh, depth-based page transitions) plus a draggable prescription range arc. No database, backend or assessment change. See [motion arc evidence](validation/MOTION-ARC-REDESIGN.md).

Store all new project documents, architecture decisions, evaluation reports and operational guides in `docs/`. The explicit exception is the executable sprint backlog: keep `sprints/config.json` and the flat numbered `sprints/sprint-NN.json` files at the repository root. Keep implementation scripts in `scripts/` and executable CI configuration in `.github/workflows/`. The root README is an entry-point link to documentation.

This document owns scope, architecture, database and dependency decisions. Sprint JSON owns issue status, acceptance evidence and completion. Do not recreate `docs/planning/backlog.json` or maintain another copy of the backlog. Describe changes to architecture here and update affected sprint records in the same change. Preserve existing imported design assets as reference material; their HTML is not the Kotlin application.

Source requirements: local `Motivance.pdf`, objectives pp. 4-5, functional requirements pp. 6-9 and nonfunctional requirements pp. 10-13. [GitHub plan #1](https://github.com/fsco101/Motivance/issues/1) tracks delivery. The sprint milestones and existing MOT issue IDs remain stable.

## Scope, delivery and capacity

Assume three to four active contributors sharing Android, computer vision, backend and QA responsibilities, with therapist input from week 1 and access to two representative Android phones. Confirm actual availability at kickoff. Story points are relative estimates, not person-days. Reserve about 20% of actual capacity for integration and defects; re-estimate after Sprint 1.

MVP includes patient, therapist and basic administrator screens in one Android application; secure sign-in and recovery; therapist-patient assignments; a small therapist-approved exercise set (target two or three); camera setup; live skeleton; angles, ROM, repetitions and duration; supported form feedback; immutable prescriptions; offline session recording; safe upload retries; history and progress charts; English/Filipino critical flows; consent and audit events.

Defer iOS, video consultations, raw video archives, custom model training, arbitrary exercise recognition and automatic diagnosis. Each new exercise needs its own camera geometry, angle conventions and evidence; adding catalogue data does not automatically implement a new movement algorithm.

| Sprint | Weeks | Delivery and acceptance gate | Existing issues |
|---|---|---|---|
| S1 | 1-2 | Therapist approves exercises and protocol; app foundation, schema/RLS and live skeleton work on target phones | MOT-01 through MOT-06 |
| S2 | 3-4 | Reliable ROM/repetition engine, quality gates, live guidance, local persistence and early accuracy report | MOT-07 through MOT-12 |
| S3 | 5-6 | Therapist prescribes; patient completes offline; results upload once and remain isolated by patient | MOT-13 through MOT-18 |
| S4 | 7-8 | History/charts, basic admin, bilingual usability, interruption recovery and MVP acceptance | MOT-19 through MOT-24 |
| S5 | 9-10 | Final accuracy/device/security evidence, defect resolution, production release and handover | MOT-25 through MOT-30 |
| S6 | 11-12 | Web art direction, design system, motion, sign-in and data layer | MOT-31 through MOT-36 |
| S7 | 13-14 | Therapist web workspace: patients, assignments, custom exercises and progress | MOT-37 through MOT-42 |
| S8 | 15-16 | Administrator web workspace at parity with Android, web hardening and release | MOT-43 through MOT-48 |
| S9 | 17-18 | Scheduler role, patient web workspace, conflict-safe booking on web and Android, and the Scheduler request table | MOT-49 through MOT-55 |
| S10 | 19-20 | My Schedule, calendar management, in-app notifications, queued email, reminders and exports | MOT-56 through MOT-62 |
| S11 | 21-22 | Waitlist, patient reschedule, attendance, weekly repeats and the Scheduler dashboard | MOT-63 through MOT-67 |
| S12 | 23-24 | Web sign-up, landing page redesign, FCM setup and final regression | MOT-68 through MOT-70 |

At each sprint kickoff, assign owners and confirm prerequisites. During week one, implement contracts and the riskiest behavior first. During week two, integrate and demonstrate the vertical workflow. Review dependency blockers midweek. A sprint completes only after its acceptance records and demo evidence are reviewed. An eight-week final release is a stretch outcome requiring the same release gates as week 10; feature completeness alone is insufficient.

Critical path: exercise protocol and camera feasibility -> measurement engine -> guided local session -> versioned assignment integration -> retry-safe upload -> therapist review -> final validation -> defect gate -> deployment. Schema/auth work proceeds alongside the camera spike. Start external distribution verification in Sprint 1 and finish configuration in Sprint 4; store approval timing is external.

In-center booking (S9-S12) is built, and [BOOKING.md](architecture/BOOKING.md) owns its data model, endpoints, screens and decisions. Patients request a specific slot on the web or Android, wait for a full one, and move or cancel their own sessions within the rules. A Scheduler confirms requests, runs the center's calendar, books weekly courses, and exports the schedule from the web. My Schedule shows each person's confirmed sessions by time, and therapists and Schedulers mark attendance. Changes reach people in the app and by queued email, and by push once the owner adds Firebase credentials. What ran is in [the final regression](validation/BOOKING-REGRESSION.md).

## Programming languages and toolchain

| Concern | Decision |
|---|---|
| Android application, UI and CV orchestration | Kotlin, Jetpack Compose, coroutines and StateFlow |
| Angle, ROM and repetition engine | Pure Kotlin, independent of Android and MediaPipe, with a TypeScript copy for the web camera; both answer the same shared cases (see [Folder structure](#planned-folder-structure)) |
| Build configuration | Gradle Kotlin DSL, version catalogue and checked-in Gradle wrapper |
| Central persistence | PostgreSQL SQL migrations, RLS and transactional functions in Supabase |
| Local persistence | Room over SQLite; Room migrations and schema exports |
| Optional privileged backend operations | Supabase Edge Functions in TypeScript only when needed; no separate inference server |
| Web workspace for every role | TypeScript, React and Vite in `web/`; see [Web workspace](#web-workspace) |
| Planning synchronization | Existing Python standard-library script and GitHub CLI |

Start with minimum Android API 26 as a proposed baseline, then confirm the client device inventory in MOT-01. Supabase's Kotlin installation guidance identifies API 26 as its baseline without additional desugaring. Confirm compatibility across MediaPipe, CameraX, Room and the selected SDK. Choose compile/target SDK to satisfy the distribution requirements at release. Select the JDK required by the pinned Android Gradle Plugin, then document the tested JDK/AGP/Gradle/Kotlin/KSP tuple; do not choose those versions independently. [Supabase installation](https://supabase.com/docs/reference/kotlin/installing)

## Packages and dependencies

The implemented subset is pinned in `android/gradle/libs.versions.toml`, with a checked-in Gradle wrapper. S2 adds Room 2.8.5 through KSP2; S3 adds WorkManager 2.10.5 and a native Android Keystore AES/GCM session vault. See `docs/operations/DEVELOPMENT.md` for the tested toolchain. The OkHttp GoTrue/PostgREST adapter implements both `AuthRepository` and `RehabilitationRepository`, with protected token restoration and one automatic refresh on an authenticated 401. No second HTTP stack is added. Avoid dynamic versions such as `latest.release`. Compose and Supabase BOMs align their own libraries; they do not align the entire toolchain.

| Capability | Gradle coordinates or plugin | Placement and use |
|---|---|---|
| Android and Kotlin | `com.android.application`, `org.jetbrains.kotlin.android`, `org.jetbrains.kotlin.jvm` | App and pure Kotlin modules |
| Compiler support | `org.jetbrains.kotlin.plugin.compose`, `org.jetbrains.kotlin.plugin.serialization`, `com.google.devtools.ksp` | Match selected Kotlin/compiler processor compatibility |
| Compose | `androidx.compose:compose-bom`, `androidx.compose.ui:ui`, `androidx.compose.foundation:foundation`, `androidx.compose.material3:material3` | UI, skeleton drawing and accessible controls |
| Activity/lifecycle | `androidx.activity:activity-compose`, `androidx.lifecycle:lifecycle-viewmodel-compose`, `androidx.lifecycle:lifecycle-runtime-compose` | ViewModels and lifecycle-aware state collection |
| Navigation | `androidx.navigation:navigation-compose` | Role routing, auth links and feature screens |
| Async/state | `org.jetbrains.kotlinx:kotlinx-coroutines-core`, `org.jetbrains.kotlinx:kotlinx-coroutines-android` | Domain flows and app threading |
| JSON | `org.jetbrains.kotlinx:kotlinx-serialization-json` | Typed API DTO serialization |
| Camera | `androidx.camera:camera-camera2`, `camera-lifecycle`, `camera-view` in the same group | Capture, lifecycle binding and PreviewView through Compose interop |
| Pose model runtime | `com.google.mediapipe:tasks-vision` | On-device landmarks; add a compatible pose `.task` model asset separately |
| Local database | `androidx.room:room-runtime`, `androidx.room:room-ktx`, `androidx.room:room-compiler` via KSP | Use one compatible stable Room family; export/test migrations |
| Persistent uploads | `androidx.work:work-runtime-ktx` | Outbox draining, network constraints and retry/backoff |
| Preferences | `androidx.datastore:datastore-preferences` | Language and setup preferences; not patient records or unprotected secrets |
| Dependency injection | `com.google.dagger:hilt-android`, `com.google.dagger:hilt-compiler`, `com.google.dagger.hilt.android` plugin | Application bindings and ViewModels; use one supported processor setup |
| Supabase | `io.github.jan-tennert.supabase:bom`, `auth-kt`, `postgrest-kt` | Identity and authenticated SQL API/RPC; Kotlin client is community-maintained |
| HTTP engine | `io.ktor:ktor-client-okhttp` | Engine compatible with the chosen Supabase/Ktor versions |
| Unit tests | `junit:junit`, `org.jetbrains.kotlinx:kotlinx-coroutines-test` | Deterministic measurement traces, state machines and repository behavior |
| Android tests | `androidx.test.ext:junit`, `androidx.test:runner`, `androidx.compose.ui:ui-test-junit4` | Instrumented UI/permission/lifecycle flows |
| Persistence tests | `androidx.room:room-testing`, `androidx.work:work-testing` | Schema upgrades, atomic saves and background upload behavior |
| Push | `com.google.firebase:firebase-bom`, `firebase-messaging` | FCM tokens and messages. Started by hand from values in `android/.env`, so an app built without them runs no Firebase |
| Google sign-in | `androidx.credentials:credentials`, `androidx.credentials:credentials-play-services-auth` 1.5.0, `com.google.android.libraries.identity.googleid:googleid` 1.1.1 | Credential Manager's Sign in with Google picker returns an ID token, which the existing OkHttp adapter exchanges at Supabase Auth (#168) |

Care chat (#105) is delivered live by Supabase Realtime, which the hosted and local Supabase projects already run; the server side adds no package. The web reaches it through the `@supabase/supabase-js` already pinned. Android (#108) adds no package either: `data/remote/LiveChat.kt` speaks Realtime's channel protocol (Phoenix, version 1.0.0) over the websocket support in the OkHttp 4.12.0 already pinned, with OkHttp pings to find a dead connection. The Supabase Kotlin client was not added because the app talks to Supabase through its own OkHttp adapter everywhere else, and chat needs only joining, heartbeats and database rows. Unsent messages are kept in Room (`chat_outbox`, database version 3, migration `FROM_2_TO_3`; version 4 adds the waiting photo or video). Chat video (#106) adds `androidx.media3:media3-transformer`, `media3-effect` and `media3-common` 1.5.1, which re-encode a picked clip to 480p H.264 and AAC on the phone; they bring no native libraries, and add about 1.2 MB to the APK. Photos use Android's own `BitmapFactory`. Files go to a private Supabase Storage bucket, inside the free plan; the web needs no new package, because it uses the browser's canvas and `MediaRecorder`.

Google sign-in (#166-#170) adds those three Android packages and nothing on the web, which uses `signInWithOAuth` with PKCE from the `@supabase/supabase-js` already pinned. Android keeps its own OkHttp adapter: the ID token goes to `/auth/v1/token?grant_type=id_token` with the raw nonce, and the session is stored like a password sign-in. Migration `202611230001_google_sign_in.sql` adds `my_sign_in()`, which tells both apps whether an account has a password, a linked Google account, and a profile still to finish, and stops a Google sign-in from adopting a pending email sign-up's details and agreement. See [GOOGLE-SIGN-IN.md](operations/GOOGLE-SIGN-IN.md).

Rejection reasons (#172), therapist colleagues (#173), the Progress avatar (#174) and queued session-video uploads (#175) add no dependencies. Migrations `202611240001_rejection_reasons.sql` (reason codes and an optional note for rejected requests), `202611250001_ask_to_record.sql` (`patient_ever_shared_video`) and `202611250002_therapist_colleagues.sql` (colleague links, the patient's opt-in, `can_view_progress` and the audited `open_colleague_patient`) are described in [DATABASE.md](architecture/DATABASE.md) and [BOOKING.md](architecture/BOOKING.md). Android queues video uploads with the WorkManager already pinned (`data/sync/VideoUploads.kt`); the web keeps them in the browser's own IndexedDB (`features/exercise/video/uploadQueue.ts`) without a library.

Add `androidx.hilt:hilt-work` and its matching compiler only if workers use Hilt integration. Add Supabase `functions-kt` only if privileged functions are implemented. `storage-kt` is optional for approved media assets; `realtime-kt` is unnecessary for the initial metrics workflow. Use Compose Canvas for the skeleton and simple trend charts initially. OpenCV, Python ML servers, cloud GPUs and a second inference runtime are not required for the baseline.

Select the lite or full pose model based on measured accuracy/latency on target phones. Record its origin, licence, checksum and model version; bundle it so downloaded instructions and inference work offline. [MediaPipe Android setup](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/android)

Dependency references: [Compose BOM](https://developer.android.com/develop/ui/compose/bom), [Room releases and setup](https://developer.android.com/jetpack/androidx/releases/room), [Hilt setup](https://developer.android.com/training/dependency-injection/hilt-android), [persistent work](https://developer.android.com/develop/background-work/background-tasks/persistent), [Supabase Kotlin modules](https://supabase.com/docs/reference/kotlin/installing). Review versions at Sprint 1 rather than treating documentation examples as a tested combination.

## Web workspace

Therapists and administrators work with a lot of data, which is cramped on a phone, so S6-S8 add a web app for those two roles. S9 opens it to patients and Schedulers, who can use everything on the web. Local history and Sync describe what is stored on a phone, so they stay there.

**Camera exercise on the web (owner's decision, 2026-11-19, epic #142).** S9 first kept the exercise session and the camera check on the phone. On 2026-11-19 the owner decided:

1. the web app gets the camera exercise, using MediaPipe;
2. it has the same features and gives the same results as the Android camera feature;
3. it is built with the current web versions and the browser's own tools, not a copy of Android's versions or code.

What must match is what a patient sees and uses, and the results. The TypeScript engine answers the same shared cases as the Kotlin one (#135). A web session saves the same fields through `ingest_session`, with `sessions.client` recording `web` or `android`. MediaPipe runs inside the browser, so camera frames and landmarks never leave the device, as on the phone. A browser that cannot run the camera gets a dialog suggesting another browser or the mobile app. Supported: current Chrome, Edge, Firefox and Safari on desktop, Chrome on Android phones and Safari on iPhones. The evidence is in [WEB-CAMERA-EXERCISE.md](validation/WEB-CAMERA-EXERCISE.md).

`web/` is a frontend only: a React and TypeScript single-page app on static hosting, with a public landing page at `/`. Supabase remains the only backend, so new tables, policies and functions go in `supabase/migrations/`, and anything needing a secret goes in `supabase/functions/`. The web app holds only the publishable key, never the service-role key.

**Administrator parity.** Per the user's instruction, Android and web must have the same administrator features. Layout can differ, but capabilities cannot. A new administrator feature ships to both apps in the same change, and a web-only bulk action or export counts as a new feature that needs Android too. [ADMIN-PARITY.md](architecture/ADMIN-PARITY.md) lists every capability, and `scripts/check_admin_parity.py` fails CI when an `admin_*` function is not called by both apps.

**Design.** [WEB-DESIGN.md](architecture/WEB-DESIGN.md) owns the art direction, extending the motion arc system to large screens. Feature screens are presentational views that take data as props: the `/design` route runs them on sample data for review, and S7 and S8 wire the same views to live data. The launch theme is light only.

**Sessions.** The workspace comes from the address, not from stored state, so a choice cannot outlive its sign-in. A signed-in session ends after 15 minutes without activity, with a 1-minute warning. The activity time is stored, so closing the browser still counts as being away, and signing out ends every tab but not the person's phone.

The stack is pinned in `web/package.json`. Each runtime dependency earns its place:

| Capability | Package | Why |
|---|---|---|
| Language and build | TypeScript 6 (strict), React 19, Vite 8 | TypeScript stays below 6.1 because `typescript-eslint` does not yet support newer versions |
| Backend access | `@supabase/supabase-js`, generated database types | Auth, queries and RPC calls; types come from the migrations, and CI fails if they drift |
| Routing and server state | React Router, TanStack Query | Pages, and caching in memory only, cleared at sign-out |
| Accessible primitives | Radix UI | Dialogs, menus, selects and tooltips with correct keyboard behaviour |
| Motion | Motion (motion.dev) | Interactive cards, transitions and arcs, and the exercise guide figure. `LazyMotion` keeps its layout engine out of the initial download |
| Landing 3D mascot | three.js 0.187.0 (MIT) | Draws Moti as a 3D model everywhere on the landing page: the hero, the "Meet Moti" scene and the closing wave. It loads in its own chunk after the landing page, with the model from `public/models/moti.glb`, and is skipped where WebGL is missing |
| Moti's guide | None: no package, no AI service, no request | A help chat for every signed-in role except the administrator, on both apps. Written answers are found by matching words on the device. `web/src/features/guide/guide.json` is the source and Android carries an identical copy in `assets/guide/`, because each app builds without the other. `scripts/check_guide.py` keeps them the same, and both apps must answer `shared/guide/questions.json` alike |
| Recorded voice-over | None in the apps: MP3 clips made ahead of time with Kokoro-82M (English) and VoxCPM2 (Tagalog), both Apache-2.0 | The voice-over's fixed lines and the built-in exercises, in `web/public/voice` with an identical copy in Android's `assets/voice/`. The device's voice says anything else. `scripts/check_voice.py` keeps clips, text and both copies in step. See `docs/operations/VOICE-OVER.md` |
| Landing scroll motion | GSAP 3.15.1 with ScrollTrigger and `@gsap/react` 2.1.2 (GSAP Standard "no charge" license), Lenis 1.3.30 (MIT) | The public landing page only: its load sequence, the Moti scene pinned to the scroll, and smooth wheel scrolling. Both load with the landing chunk, so signed-in workspaces never download them |
| Body tracking | `@mediapipe/tasks-vision` 1.2.3 (Apache-2.0), with Android's `pose_landmarker_lite.task` (`float16/1`) | The web release of MediaPipe, on the graphics chip in a Web Worker. The model comes from `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`, SHA-256 `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`; its distribution-terms review is pending, as on Android. `docs/validation/pose-model.json` records both copies, and `scripts/check_pose_model.py` keeps them identical. Loaded only by the camera pages |
| Session video | `mediabunny` 1.65.2 (MPL-2.0) | Writes MP4 with WebCodecs where `MediaRecorder` cannot, and makes a recording 480p and five minutes for sharing. It replaces the deprecated `mp4-muxer`, and is loaded only when a video is recorded or shared |
| Languages | i18next, react-i18next | English and Filipino, with a parity check |
| Icons and fonts | Phosphor Icons, Fontsource | Tree-shaken icons, and self-hosted Bricolage Grotesque and Atkinson Hyperlegible Next |
| Styling (build only) | Tailwind CSS 4 | Design tokens as the only available values |
| Testing (build only) | Vitest, Testing Library, Playwright, axe-core | Unit, contract, browser and accessibility checks |

**Browser tools used by the camera exercise.** Each is part of the browser; nothing extra is installed.

| Tool | Used for | Without it |
|---|---|---|
| `getUserMedia` on a secure page | The camera, at 640×480 like the phone | The dialog suggesting another browser or the mobile app |
| WebAssembly, `createImageBitmap` | MediaPipe and handing frames to it | The same dialog |
| `requestVideoFrameCallback` | Measuring each new camera frame once | The same dialog |
| Web Worker | Detection off the page's thread | Detection runs on the page's thread |
| WebGL (MediaPipe's GPU delegate) | Detection on the graphics chip | Detection on the processor, which is slower; the shared slow-camera rule warns the patient |
| Canvas 2D | The skeleton, protractor and the recording's frames | Required by every supported browser |
| Web Speech (`speechSynthesis`) | Spoken lines without a recording, such as a therapist's own exercise | Those lines are shown as text |
| Web Audio | The recorded voice-over and the finish tune | The browser's own voice says every line, and the finish has no tune |
| `MediaRecorder` (MP4) | Recording a session video | WebCodecs and Mediabunny record instead |
| WebCodecs | Recording where `MediaRecorder` cannot do MP4, and shrinking a video to share | "This browser cannot record session videos", or, when only shrinking is missing, a recording can be downloaded but not shared |

Three proposed packages were dropped. Storybook became a development-only `/design` route, which renders the real views on sample data and is not bundled. Recharts became a small SVG chart, which keeps gaps honest and saves initial download. TanStack Table was not needed for the current tables; reconsider it if S8 needs more.

Initial JavaScript is budgeted at 300 KB compressed, enforced by `scripts/check_web_bundle.py`. Almost all of it is libraries, so each feature page loads lazily by route. Booking text lives in `locales/booking.en.json` and `booking.fil.json`, which load with the booking and patient pages, because both languages of `en.json` and `fil.json` sit in the first download.

## System architecture

```mermaid
flowchart TD
  Camera[CameraX timestamped frames] --> Pose[MediaPipe pose adapter]
  Pose --> Quality[Visibility and tracking quality gate]
  Quality --> Engine[Pure Kotlin angles ROM and repetition engine]
  Prescription[Immutable downloaded prescription] --> Engine
  Engine --> UI[Compose skeleton and visual guidance]
  Engine --> Repo[Session repository]
  Repo --> Local[Room session checkpoint and outbox]
  Local --> Worker[WorkManager upload retries]
  Worker --> API[Authenticated transactional ingestion RPC]
  Auth[Supabase Auth] --> API
  API --> DB[PostgreSQL with RLS]
  DB --> Refresh[Repository refresh into local cache]
  Refresh --> Review[Patient history and therapist dashboard]
  WebCamera[Browser camera getUserMedia] --> WebPose[MediaPipe web in a Worker]
  WebPose --> WebQuality[Same quality gate]
  WebQuality --> WebEngine[TypeScript engine, same shared cases]
  Prescription --> WebEngine
  WebEngine --> Canvas[Canvas skeleton and React coaching]
  WebEngine --> WebSave[Save directly, retry from the tab]
  WebSave --> API
```

The lower branch is the web camera exercise. It saves directly, with no local outbox; a failed save waits in the open tab with Try again, and the server accepts each session once.

Run pixel conversion and inference off the main thread; serialize the lightweight assessment engine and UI commands on the main thread and draw only the latest coherent result. Use backpressure rather than queueing stale frames. Transform landmarks for rotation, preview crop and mirroring before drawing. Choose each exercise's 2D/estimated-3D angle convention explicitly. Reject low-confidence/degenerate samples before updating valid ROM extrema or repetition state. A lost skeleton suspends measurement updates and asks the user to reposition.

Use hysteresis and minimum-duration rules for full movement cycles. Store completed and incomplete repetitions separately. Display target reached only when the current valid sample satisfies the prescribed rule. Keep model output, assessed angle, filtering delay and tracking quality distinguishable. The skeleton is a visualization of estimated landmarks, not a reference measurement.

Room is the local source of recorded sessions and cached assignments; repositories refresh assignments from authorized cloud data. The shared therapist/patient history dashboard is an online, in-memory read with fresh server authorization, separate from owner-scoped local history. Changing account/filter or a failed history request clears displayed records. Pin a prescription version at session start. Atomically save session completion and an outbox record, upload with the same UUID on retry, and acknowledge only after a server transaction succeeds. Never merge new prescription targets into an active or historical session. Interrupted drafts remain interrupted until explicitly resumed or discarded.

History reads use existing RLS-protected session/prescription/exercise/measurement tables; no SQL migration, privileged key or chart library is required. Require one patient per query and use 50-record keyset pages ordered by UTC start time and UUID, with one lookahead record. Inclusive calendar dates use UTC midnight through the next day exclusively. Read every child metric and the session's referenced prescription, including old targets when an assignment changes. Charts separate patient, exercise version, side, prescription version, metric, model and algorithm. Draw only completed sessions with valid finite ROM and positive valid-frame counts; limited/invalid/interrupted/missing samples leave gaps. Chart positions follow session order, not elapsed time. The loaded-record count and explicit older-page action bound what the chart claims to summarize. See [MOT-19 evidence](validation/SPRINT-04-HISTORY.md).

## Required database design

The form refinement adds `first_name` and `last_name` through migrations `202611010006_profile_validation.sql` and `202611010007_username_boundaries.sql`. New writes require both; `full_name`/`display_name` remain derived compatibility fields. Existing full names are preserved without guessing a family-name boundary: the editor prefills the original name and requires the user to confirm the split on the next save. `UsernamePolicy` and `username_allowed(text)` validate the same ASCII username format and curated multilingual/transliterated offensive-word patterns, normalize case, underscores and common digit substitutions, and include targeted short-word boundaries to reduce false positives. This is a bounded moderation list, not comprehensive detection of every language, euphemism or evasion. New terms require matching Kotlin and SQL changes and regression checks. No new runtime dependency is used.

`designsystem/DateInput.kt` supplies native calendar selection for birthdate and history filters, preserving ISO dates in storage while presenting localized labels. Birthdate selection excludes future dates and dates older than 120 years. Age remains derived. Shared profile forms group personal/contact/account details with field-level validation and supporting text; profile summary and home session dates use readable date formatting. See [form refinement evidence](validation/FORM-DESIGN-VALIDATION.md).

Profile photos replace the bundled person/star/heart choice (migration `202611040002_profile_photos.sql`). Since `202611170001_profile_photo_storage.sql` they are stored in the public Supabase Storage bucket `avatars` instead of Cloudinary, so they need no third-party account or secret. Both apps let the person crop the picture under a circle (drag and zoom; keyboard on the web, TalkBack actions on Android), then shrink it on the device to one 384 px WebP (JPEG where a browser cannot write WebP) under 60 KB. `start_profile_photo()` issues a per-user, unguessable, single-use path valid for one hour and limited to 10 per hour; a Storage policy lets only that person store a file there, the bucket refuses anything over 100 KB or of another type, and `set_my_profile_photo()` checks the stored file before saving its path in `profiles.photo_url`. Each app builds the address from its own backend URL. Administrators can remove photos (`admin_clear_photo`). Retired files are removed through the Storage API by `scripts/cleanup_profile_photos.py`. No new dependency is added on either app: Android draws the crop with Compose and loads images through the existing OkHttp client with a small in-memory cache, and the web uses a canvas. See [profile photo operations](operations/PROFILE-PHOTOS.md) and [evidence](validation/PROFILE-PHOTO-STORAGE.md).

Photos travel with names (migration `202611130001_avatars_everywhere.sql`): every function that returns a person's name to a screen returns their photo beside it, and notifications record their subject, so both apps show a face wherever a name appears without widening the `profiles` policy. Exercise plans, finished sessions, a daily practice reminder, inactivity and care-team changes notify through the same queue as bookings (migration `202611130002_care_and_exercise_notifications.sql`), with push on Android only, per-group push switches in `notification_settings`, and email for booking kinds only. See [NOTIFICATIONS.md](operations/NOTIFICATIONS.md) and the [design](superpowers/specs/2026-11-13-avatars-and-notifications-design.md).

Exercise schedules (epic #124, migration `202611170004_exercise_schedules.sql`) let a therapist give a patient's exercises a start date, an end date and rest days. On each exercise day the patient sees that day's exercises, a finished one leaves the list until its next exercise day, and a missed day is not carried over. Exercises without a schedule stay due every day. The server rules are in [DATABASE.md](architecture/DATABASE.md#exercise-schedules) and the design in [the spec](superpowers/specs/2026-11-17-exercise-schedule-design.md). No package is added.

Session videos (#129, migration `202611170007_session_videos.sql`) reach the therapist only when the patient shares one: the phone makes it smaller with the Media3 Transformer already used for chat video, and the server keeps it in a private bucket for 15 days. Both apps play it from a short-lived link, Android with the platform `VideoView`. No package is added. See [DATABASE.md](architecture/DATABASE.md#session-videos-shared-with-the-therapist).

The demonstration model (#179, migration `202611300001_guide_figure.sql`) is the patient's choice of a male or female animated model, kept in `profiles.guide_figure` so the phone and the web match, and cached on the phone for offline use. Only hair and clothing outlines differ (`GuideOutline.figure` on Android, `FIGURES` in `web/src/features/exercise/guide/outline.ts`); joints, range and measurement are shared. Until chosen, both apps show the original drawing, the male model. The voice-over language (#177, migration `202611300002_voice_language.sql`) is English or Tagalog, independent of the app's display language and kept in `profiles.voice_language` (cached on the phone). Device text-to-speech speaks repetition results, set cues, the exercise's instructions (Listen, before the camera) and positioning guidance (the on-screen tracking messages, once a problem lasts 1.5 s, never the same one within 10 s); without a Tagalog voice it speaks English with Tagalog text and settings say so. Therapists can upload their own demonstration video for an exercise (#178, migration `202611300003_demo_videos.sql`), from Exercises on the web and Demonstration videos on Android: chosen or recorded, made 720p and at most two minutes on the device, and shown only to the therapist and their linked patients with that exercise. Patients follow either that video or the animated guide on the exercise's start screen (#180, migration `202611300004_demo_choices.sql`): the video first once there is one, the choice remembered per exercise on the account, and the animation with a short note whenever the video cannot play. Before the camera opens for a prescribed exercise, both apps ask "Before you start" (#181): three self-reported items, with a warning that recommends rest or contacting the therapist; nothing is recorded.

Patient demographics extend the native signup/profile workflow through `public.patient_profiles` (migration `202611010005_patient_profiles.sql`). It stores a case-insensitive unique username, full name, gender, birthdate, address, contact number, one of three bundled avatar choices, and server-recorded `system-purpose-v1` consent version/time. Age is calculated from birthdate rather than stored independently. `save_my_profile(jsonb)` validates and writes only the authenticated active owner, preserves original consent evidence and updates the existing display name; client-supplied owner/email/consent timestamp/version cannot change identity or consent history. Auth signup metadata is treated as untrusted profile input and never grants roles. Legacy/service-provisioned accounts without demographics must complete the consent form before saving a detailed profile.

RLS permits the owner, active linked therapists and trusted administrators to read demographic data. Unlinked/revoked therapists and unrelated patients cannot read it; no direct client mutations are granted. Demographics are not added to Room or the session vault. Email remains fixed in the profile editor. Password changes verify the current password with Auth before updating it; passwords remain in transient UI memory. Profile/UI state resets on account changes. Supported avatars are bundled person/star/heart illustrations; no media upload or storage dependency is introduced. See [profile implementation evidence](validation/PATIENT-PROFILES.md).

The live camera screen now places `MeasurementControls` (explicit consent/Start, preview/recording/paused status and phase-specific return/reach guidance) above SkeletonPreview. Camera preview alone never starts repetition collection. Pause measurement can retain the preview while discarding the unfinished cycle. Demo counting remains debug-only and LOCAL_ONLY; the same assessment engine handles prescribed results. The renderer, model, thresholds, repetition rules, Room schema and upload contracts are unchanged by this clarification. See [live assessment troubleshooting](operations/LIVE-ASSESSMENT-TROUBLESHOOTING.md).

Issues #95 to #97 (2026-11-08) put a repetition coach inside the SkeletonPreview card, above the image. It names the step the engine is waiting for (start, reach, hold, return) and keeps each counted or missed result on screen for 2.5 seconds, because the engine clears its own feedback on the next frame. `RepOutcome` in `core/assessment` reads results from consecutive snapshots, only during active measurement. `PerformancePolicy.frameAction` skips a late frame instead of pausing measurement, and a refused Start is explained. Spoken feedback uses the Android framework's TextToSpeech, so there is no new Gradle dependency, plus a manifest `<queries>` entry. It speaks English when the phone has no Filipino voice and plays a tone when it has no voice at all. A switch on the camera screen, remembered per phone, turns it off. Timing is shown and typed in seconds in both apps (`Seconds` in `core/domain`, `secondsText` on the web); prescriptions still store milliseconds, so the database is unchanged. Thresholds and counting rules are unchanged. See [repetition coach and timing evidence](validation/REPETITION-COACH-AND-TIMING.md).

Custom exercises (migration `202611050001_custom_exercises.sql`) add `exercises.owner_id` and the `joint-angle-v1` algorithm, whose definition names a `measured_joint`. `create_custom_exercise` and `archive_custom_exercise` are the only write paths; `can_read_exercise` limits reads to the owner and accounts with access to a patient it was prescribed to. Built-in exercises have no owner. `ExerciseRules.measuredJoint` drives the measurement chain for every exercise. Built-in `joint-angle-v1` exercises (`202612060001_stroke_exercise_presets.sql`) carry suggested targets, a camera view, a reading reliability and a Filipino name; the first two measure the neck (`BodyJoint.NECK`: hip, shoulder, ear), which therapists cannot choose for their own exercises ([stroke exercise presets](validation/STROKE-EXERCISE-PRESETS.md)).

Therapists can set an optional `focus_joint` in immutable prescription `parameters` (SHOULDER/ELBOW/WRIST/HIP/KNEE/ANKLE), using the prescription's anatomical side. `BodyJoint` provides explicit landmark/chain mappings; `ExerciseRules.focusJoint` is pinned through cache, draft recovery and upload. The presentation labels visual focus separately from the algorithm's measurement joint. Existing supported algorithms remain elbow flexion/shoulder abduction; focus selection does not add another assessment. Migration `202611010004_prescribed_focus.sql` validates allowed parts and session/prescription agreement while accepting legacy default-focus payloads. Room remains v2; optional JSON decoding preserves legacy defaults without rewriting queued payloads. See [prescribed focus operation](operations/PRESCRIBED-FOCUS.md).

Live skeleton presentation is isolated in `app/.../feature/exercise/SkeletonPreview.kt`. It shares the existing PreviewMapping transform with the camera bitmap, highlights the selected anatomical exercise chain, and displays quality-aware angle/repetition tiles. This adds no model/dependency, storage schema, network API or assessment-rule change. See [overlay refinement evidence](validation/SKELETON-OVERLAY-REFINEMENT.md).

S4 administration is implemented in `202611010002_administration.sql`; `202611010003_localized_catalogue.sql` appends bilingual development definitions without rewriting earlier versions. Administrator RPCs check the current active role, serialize account/role/link changes, reject self-role/status modification, revoke links/assignments when a therapist role is removed, and audit changes. Catalogue instruction edits append immutable versions of existing supported algorithms; they cannot introduce unimplemented algorithms. The Android `feature/admin/` ViewModel uses `AdministrationRepository` through the same authenticated OkHttp adapter and public client key. Account-directory pagination uses 50 rows plus lookahead; links/catalogue currently have explicit 500/100-row bounds. No privileged key or separate admin service is shipped. Migration `202611040001_admin_workspace.sql` adds read-only administrator RPCs for the redesigned workspace: `admin_accounts(uuid,text)` replaces the one-argument directory with literal, case-insensitive search across name/email/username/ID and returns email and account dates; `admin_summary()` returns whole-system counts; `admin_links()` returns named links; `admin_activity(bigint)` pages the audit feed (30 rows plus lookahead). Each calls `require_admin()`; no table, policy or mutation path changes. See [administrator workspace evidence](validation/ADMIN-WORKSPACE-REDESIGN.md). Migration `202611170002_admin_backend_status.sql` adds `admin_backend()`, read by both apps' overview: database and file storage against the plan limits in the one-row `backend_plan` table, the largest tables, files by bucket, scheduled jobs, the notification queue, sign-ins, push phones and 14 days of daily activity. Both overviews now open with it and place the section cards below the charts; see [backend status](operations/BACKEND-STATUS.md).

S4 keeps the existing dependency tuple. Downloaded bilingual instructions retain both authored languages offline, including after a language change; legacy English-only versions remain unchanged. A non-sensitive `appearance` SharedPreferences file persists the language override; Activity context localization supplies English/Filipino resources. No clinical data or tokens enter this preference. Room remains v2. Camera analysis remains on its executor with a bounded one-frame UI handoff; callbacks after disposal/backgrounding are ignored. A lifecycle revision cancels a delayed Start after interruption. Severe thermal status pauses collection/releases camera resources; unavailable thermal telemetry does not reject a device. The existing provisional 250ms p95 threshold produces a warning after at least 60 samples, not a validated phone-eligibility gate. Device performance and clinical accuracy remain deferred follow-ups. Production preparation and current Play/API/native-runtime dependencies are in [PRODUCTION-READINESS.md](operations/PRODUCTION-READINESS.md); target API 35 is not claimed ready for current API-36 Play submissions.

Use **PostgreSQL through Supabase** for shared, relational records and **SQLite through Room** for local state. Supabase is the hosting/auth/API platform, not a separate database engine. Redis, MongoDB, a vector store and a time-series service are unnecessary for the initial scope. Keep binary media in private object storage only when justified; never put video blobs in database rows.

### PostgreSQL tables

| Table | Primary relationships and fields | Integrity and access rule |
|---|---|---|
| `auth.users` | Supabase-managed identity | Do not duplicate credentials in public tables |
| `profiles` | `id` references auth user; display name, locale, active flag; `guide_figure` (`male`/`female`, null until chosen, #179); `voice_language` (`en`/`fil`, null follows the app language, #177) | User reads own profile; the owner may change display name, locale, `guide_figure` and `voice_language`; protected fields changed only through trusted operations |
| `user_roles` | user ID plus patient/therapist/scheduler/admin role | Server-controlled membership; users cannot self-promote |
| `patients` | patient UUID, unique user ID, minimal therapist-approved profile | Minimize collected clinical fields; patient-scoped RLS |
| `therapist_patients` | therapist ID, patient ID, active interval, assigned by | Trusted link management; one active link per pair |
| `exercises` | stable code, joint definitions, camera setup, supported sides, active flag | Catalogue identity; deactivate instead of deleting referenced definitions |
| `exercise_versions` | exercise ID, version, algorithm key, measurement convention, model/rule metadata, localized instructions | Immutable published definitions; unique exercise/version |
| `exercise_assignments` | patient ID, prescribing therapist, active state, current version reference | Patient reads; assigned therapist writes permitted prescriptions |
| `prescription_versions` | assignment ID, exercise version ID, side (`left`, `right` or `bilateral` for both sides, left first), degree thresholds, target repetitions, duration/form rules including an optional time per side, author and timestamp | Immutable; edits create a new version; validated rule schema |
| `sessions` | client UUID, patient ID, prescription version ID, start/end, status, model/algorithm/app versions | Ownership must match prescription; stable idempotency key |
| `session_measurements` | session ID, metric key, joint/side, min/max/ROM degrees, completed/incomplete counts, quality summary | Unique metric per session; child policy follows authorized parent |
| `consents` | patient ID, consent type/version, granted/withdrawn timestamps | Append history; camera permission does not equal data consent |
| `audit_events` | actor, action, target type/ID, timestamp, minimal change metadata | Trusted append; no patient/client edits or token/raw-video logging |
| Booking tables | `center_settings`, `center_hours`, `center_holidays`, `center_closures`, `therapist_time_off`, `booking_series`, `bookings`, `booking_events`, `booking_waitlist`, `notifications`, `notification_deliveries`, `device_tokens`, `notification_settings` | Fields and rules are in [BOOKING.md](architecture/BOOKING.md). Clients reach them through functions, which re-check the caller |
| `conversations` | One per therapist and patient pair (composite key to `therapist_patients`); time of last message | Created when a link becomes active; read only through functions |
| `chat_messages` | Conversation, sender or null for a system note, kind, body up to 2,000 characters, `data`, deletion mark | Client-made ID makes sending idempotent; written only by functions; row rule follows the link; delivered live by Supabase Realtime |
| `chat_reads` | Conversation, person, how far they have read | Written by functions; gives unread counts and "seen" |

Allow measurements for multiple tracked joints without duplicating session identity. Prefer explicit typed columns for primary metrics and targets. Reserve JSONB for versioned exercise-specific configuration and quality summaries validated against a known schema. Optional repetition detail can be added after a demonstrated review need; per-frame pose storage is excluded by default.

Use UUID keys, `timestamptz` in UTC, explicit units and side enums/checks. Enforce valid status transitions, nonnegative counts/durations, finite angle values and clinically approved per-exercise ranges. Do not hard-code all joints to 0-180 degrees. Add indexes on active therapist-patient links, assignment patient/status, sessions patient/start time and child session IDs; index policy lookup keys. Use composite constraints or transactional validation to prevent a session referencing another patient's prescription. Keep historical model and rule provenance reproducible.

```mermaid
erDiagram
  PATIENTS ||--o{ THERAPIST_PATIENTS : assigned
  PATIENTS ||--o{ EXERCISE_ASSIGNMENTS : receives
  EXERCISES ||--o{ EXERCISE_VERSIONS : versions
  EXERCISE_ASSIGNMENTS ||--o{ PRESCRIPTION_VERSIONS : versions
  EXERCISE_VERSIONS ||--o{ PRESCRIPTION_VERSIONS : prescribes
  PRESCRIPTION_VERSIONS ||--o{ SESSIONS : performed
  SESSIONS ||--o{ SESSION_MEASUREMENTS : measures
  PATIENTS ||--o{ CONSENTS : authorizes
```

RLS must protect every patient-bearing table, including child measurements and linked views. Test anonymous access, patient A/B, assigned/unassigned therapists and administrators through direct API requests. Account provisioning, role assignment and invitation operations run through a trusted backend. Never ship a database password or service-role key in the APK. Use private storage policies if storage is introduced.

### Local Room tables and synchronization

Current S3 database version is **2**, with `SessionMigrations.FROM_1_TO_2`, both exported schemas and a file-backed migration test. `consent_events` stores durable owner-scoped grant/withdrawal events; `local_sessions` pins the grant ID; `sync_outbox` adds attempts/error state; `cached_prescriptions` adds its download timestamp. Existing S2 `PENDING` payloads have no durable consent event and migrate to `REVIEW_REQUIRED`; they are retained without retroactive upload. New completed prescribed results use payload schema 2. Consent is uploaded before its dependent session, and a stored payload never changes on retry.

`SessionSyncWorker` runs with connected-network constraints and 30-second exponential backoff, with at most eight transient attempts per item. A 401 waits for sign-in; permanent 4xx validation/access/conflict errors remain rejected; only a matching server acknowledgement marks an item `SYNCED`. Explicit Sync retries exhausted/auth-waiting items; periodic 15-minute work covers process termination between database commit and enqueue. Work is scoped by owner; restored encrypted credentials must match that owner before any upload. A server advisory lock, canonical payload hash and a single PostgreSQL transaction prevent duplicate or partial parent/child writes. No background token or password is placed in `.env`.

The S2 paragraphs below describe its original baseline. In current S3, prescribed outbox entries upload through the worker; authentication restores through the backup-excluded Keystore vault. Supported downloaded prescription timing/form parameters are read from the immutable version's `parameters` JSON rather than merged into an active session. Development catalogue publication is not a clinical-approval claim.

S2 implementation: `SessionDatabase` v1 contains `cached_prescriptions` (owner/version key, pinned rules, instructions, expiry 72 hours after the last successful download, `OFFLINE_EXERCISE_WINDOW_MS`, #161), `local_sessions` (UUID, owner, immutable rules, aggregate checkpoint, draft/interrupted/completed state) and `sync_outbox` (session UUID key/FK, owner, payload and state). Exported schemas live in `android/app/schemas/`. The following entities describe the fuller S3 synchronization design; they are not additional implemented tables. S1 had no Room database, so v1 is a new database; future upgrades require migrations rather than destructive fallback.

`ExerciseSessionViewModel` feeds the pure `MovementAssessment` engine, checkpoints at most twice per second and on interruption, and completes session/outbox in one Room transaction. Recovery preserves totals/extrema/reason counts but discards a partial cycle, requires fresh calibration, and never auto-resumes. Demonstration thresholds are debug-only and their outbox state is `LOCAL_ONLY`. Downloaded supported patient prescriptions use pinned server versions; their outbox is `PENDING`. No S2 upload worker sends either payload. Auth tokens remain memory-only: a cold-start clinical session still needs online sign-in. See [S2 implementation and geometry](validation/SPRINT-02-IMPLEMENTATION.md).

| Local entity | Purpose |
|---|---|
| `CachedAssignment` / `CachedPrescriptionVersion` / `CachedExerciseVersion` | Downloaded, user-scoped instructions and immutable targets with freshness/expiry metadata |
| `SessionDraft` | Checkpoint state, valid extrema, repetition state and interruption status |
| `LocalSession` / `LocalMeasurement` | Completed result retained until acknowledged and through the approved local retention period |
| `SyncOutbox` | Unique session ID, payload version/hash, pending/retry/rejected/acknowledged state, attempt count and last error |

Outbox uniqueness is per session. Server ingestion validates authenticated ownership and accepts identical retries once; a reused UUID with a conflicting payload is rejected rather than silently replacing the result. Validate and insert the session and measurements in one transaction. Authentication errors wait for sign-in, transient errors back off, permanent validation failures become actionable errors. Store and show pending/failed/synced status.

Protect local records with app-private storage, exclusion of sensitive caches from device backup, user isolation and an explicit sign-out/retention policy. Persist tokens only through a reviewed protected session store; DataStore and Room do not provide encryption by themselves. Evaluate encryption needs during the security issue. A disconnected phone cannot immediately learn a revocation: define cache validity and explain that limitation in the pilot policy.

Create versioned SQL migrations under `supabase/migrations/`, use synthetic seeds, export Room schemas, and test upgrades. Development and production use separate configurations. Include a synthetic backup restore drill before release and document remote/local/backup retention and deletion behavior. No live patient data should be used in CI fixtures.

## Planned folder structure

The frontend is the native Android app in `android/`: Compose screens and theme are under `app/src/main/java/com/motivance/feature/` and `designsystem/`, with Android resources under `app/src/main/res/`. Camera, pose detection and the `core/` modules also execute on the phone. The backend implementation is under `supabase/`: database tables, authorization policies and SQL functions in `migrations/`, development configuration in `config.toml`, synthetic data in `seed.sql`, email templates in `templates/`, and database tests in `tests/`. `supabase/functions/` is reserved for future Edge Functions; no custom function is implemented there yet. Supabase provides the running auth and REST services. The Kotlin `data/remote/` package is a frontend API client, and `scripts/` contains development automation rather than a deployed backend. `android/.env` and its safe template belong to the Android build; imported Stitch HTML is a design reference rather than the shipped frontend.

Sprint 1 implements a runnable Android build with Gradle settings/build scripts, wrapper and version catalogue. The three modules are `:app`, `:core:domain` and `:core:assessment`; packages keep features separate. Later-sprint feature folders remain placeholders. Extract additional modules only when an actual dependency/build boundary requires it.

```text
Motivance/
  android/
    app/src/main/
      java/com/motivance/
        di/                       # Application composition and bindings
        navigation/               # Role routing and deep links
        designsystem/             # Accessible reusable Compose UI
        data/
          local/                  # Room entities, DAOs and mapping
          push/                   # Firebase start-up, device registration and notifications
          remote/                 # Supabase DTOs and calls
          repository/             # Domain repository implementations
          sync/                   # WorkManager and outbox coordination
        vision/
          camera/                 # CameraX lifecycle and transforms
          pose/                   # MediaPipe adapter and landmark quality
        feature/
          auth/
          booking/                # Booking, My bookings, moving a session and My Schedule
          notifications/          # The bell and the list
          patient/
          exercise/               # Setup, overlay and live guidance
          rehabilitation/         # Connected assignments, history filters and charts
          therapist/
          admin/
      assets/models/              # Verified pose model asset
      res/values/                 # Default strings and resources
      res/values-fil/             # Filipino strings
    app/src/test/                 # App unit tests
    app/src/androidTest/          # Device/UI/lifecycle tests
    app/schemas/                  # Room exported schema history
    core/domain/src/main/kotlin/com/motivance/domain/
    core/domain/src/test/kotlin/
    core/assessment/src/main/kotlin/com/motivance/assessment/
    core/assessment/src/test/kotlin/
    gradle/                       # Version catalogue; wrapper created in S1
  web/                            # Web frontend for every role
    src/
      design/                     # Tokens and theme
      components/                 # Shared accessible components
      motion/                     # Motion tokens and animated primitives
      auth/                       # Sign-in, sign-up, role routing, idle sign-out
      data/                       # Typed Supabase access and generated types
      layout/                     # Rail, top bar and breadcrumbs
      features/                   # Presentational views and pages, by workspace
        exercise/assessment/      # TypeScript copy of core:assessment for the web camera
      landing/                    # The public page and Moti, its mascot
      gallery/                    # Development-only design review, not bundled
      locales/                    # English and Filipino
    tests/                        # Contract, browser and accessibility tests
  supabase/
    migrations/                   # Tables, policies, functions and indexes
    functions/                    # notification-dispatch and booking-calendar, with their shared email and push code
    tests/                        # SQL/RLS/transaction checks
    seed.sql                      # Created in S1 with synthetic data
    config.toml                   # Created in S1 by Supabase CLI
  shared/
    assessment/                   # Landmark cases both measurement engines must answer identically
    guide/                        # Questions Moti's guide must answer identically on both apps
  docs/
    PLAN.md                       # Scope and architecture authority
    SPRINTS.md                    # Sprint maintenance and sync guide
    architecture/                 # Future ADRs and detailed database decisions
    validation/                   # Protocols and de-identified reports
    operations/                   # Build/deploy/restore/incident runbooks
  sprints/
    config.json
    sprint-01.json
    sprint-02.json
    sprint-03.json
    sprint-04.json
    sprint-05.json through sprint-12.json
  scripts/sync_sprints.py
  .github/workflows/sprint-sync.yml
```

`core:domain` owns immutable models, repository interfaces and use cases without Android or Supabase imports. `core:assessment` depends on domain models and implements angle math, quality rules, filters and repetition state machines without Android/MediaPipe imports. The app maps model outputs to domain landmarks and implements platform/storage/network adapters. Features call domain contracts and do not access other feature internals. Use ViewModels with immutable UI state and lifecycle-aware collection. Never add camera SDK types to the pure Kotlin engine.

**One measurement on both apps.** The web camera measures with a TypeScript copy of `core:assessment` in `web/src/features/exercise/assessment/`, chosen over compiling Kotlin to JavaScript because the engine is small and the web build stays free of a Kotlin toolchain. It keeps Kotlin's 32-bit float arithmetic where a decision depends on it. `shared/assessment/cases.txt` (written by `scripts/generate_assessment_cases.py`) replays landmark sequences for every joint, both sides, the hold, incomplete, too-fast and timed-out repetitions, lost tracking, pause, restore and each limit. The Kotlin engine writes its answers to `expected.txt` (`SharedCasesTest`), and the web engine must reproduce them (`sharedCases.test.ts`). Changing a rule in only one engine fails one of those tests, so a rule changes in both together. Both CI workflows run when either engine or the cases change.

## Validation, release and operational gates

In S1 agree angle conventions, positioning, reference instrument/procedure, sample/repetition counts, error and repeatability thresholds, allowed latency and unsupported-condition behavior with the therapist. Report results per exercise, joint/side and device. Do not choose error thresholds after observing model results. Run initial comparisons in S2 and repeat the final protocol on the release candidate in S5.

Meaningful checks cover known angle vectors, degenerate inputs, jitter and incomplete cycles, tracking loss, prescription version changes, offline retries after a server commit, process death, schema upgrades and RLS isolation. Device checks cover lower-spec and mid-range phones, full expected session duration, preview alignment, memory/thermal behavior and feedback latency. Assess ordinary operation response against the PDF's approximately three-second target under a documented network setup. Review large text, touch targets and feedback comprehension with representative users in English and Filipino.

Release requires no critical access, invalid-measurement, session-loss or core-task blocker; therapist-reviewed validation; successful backup restore; approved consent/retention handling; signed APK/AAB; production smoke test; and documented support ownership. Store submission and approval are distinct states. Do not mark a sprint done while external review or failed release gates remain undisclosed.

Planning budget remains approximately USD 25-50/month for a small metrics-only deployment, plus the earlier USD 25 one-time Play registration estimate; recheck current provider prices before purchase. Excludes labor, devices, taxes, SMS, clinical evaluation and extra environments. On-device inference avoids per-frame cloud processing costs. Add quota alerts and custom email delivery before the live pilot. No service purchases or production provisioning occur as part of this planning update.

## Completion workflow

Local development configuration is stored in ignored `android/.env`, with a credential-free `android/.env.example`. Generate it using `python scripts/setup_local_env.py` after starting the local Supabase stack. The Android build reads the emulator-specific endpoint and public client key; it never needs the service-role key. Database and live local-auth checks now pass; see `docs/validation/SPRINT-01-IMPLEMENTATION.md` for current evidence and physical/clinical acceptance still pending.

Use the evidence-based process in [SPRINTS.md](SPRINTS.md). The user's standing instruction is to close solved issues immediately and implemented sprint milestones when all their issues are resolved. Run `python scripts/sync_sprints.py --validate-only`, preview with `python scripts/sync_sprints.py`, then use `--apply` in the same work session. Completion requires engineering evidence, an accurately named reviewer and a timezone-aware timestamp. Explicitly user-deferred therapist/device checks remain false and linked to the follow-up checklist, with their nonblocking implementation disposition recorded. Failed engineering checks stay open. The sync workflow also runs after its changes are published to `develop` or `main`; implementation closure never establishes clinical validation or release readiness. See [closure review](validation/IMPLEMENTATION-CLOSURE.md).
