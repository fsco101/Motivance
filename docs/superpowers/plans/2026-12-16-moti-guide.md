# Moti Guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline help chatbot, fronted by Moti's head, in the patient, therapist and scheduler workspaces on web and Android.

**Architecture:** All answers live in one JSON file, kept as identical copies in each app and compared by a script. A small keyword matcher is written twice (TypeScript and pure Kotlin) and both replay `shared/guide/questions.json`. Each app adds one button and one panel to its existing frame; no page changes.

**Tech Stack:** React 19, Radix Dialog, i18next, Vitest, Playwright; Kotlin, Compose Material 3, JUnit. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-16-moti-guide-design.md`

## Global Constraints

- No AI API, model, key or network request anywhere in the guide.
- Roles: patient, therapist, scheduler. Never the administrator workspace, never signed out.
- Every answer in English and Filipino, using the exact button names shown on screen.
- Nothing typed is saved, logged or sent.
- Health words always get the fixed health reply, before any topic is considered.
- Do not commit or push unless the owner asks; only `develop` when they do.

## Review Focus

1. **A health question that also names a feature** ("my knee hurts during exercise") gets the health reply, not a topic. Pinned in `questions.json`.
2. **"Contact number"** must not read as "numb". Pinned in `questions.json`.
3. **A mostly unrelated question** ("book a flight to Cebu") must not get a confident answer. Pinned in `questions.json`.
4. **Switching account or workspace** must not show the previous conversation. Web e2e and Android view-model test.
5. **A short page that cannot scroll** must not leave its last item under the phone button. Web e2e; Android end spacer.

---

### Task 1: Content and its checker

**Files:** Create `web/src/features/guide/guide.json`, `android/app/src/main/assets/guide/guide.json` (copy), `shared/guide/questions.json`, `scripts/check_guide.py`, `scripts/test_check_guide.py`. Modify both app CI workflows.

**Produces:** `guide.json` = `{ignore[], health[], greetings[], thanks[], places{role:[{id, en, fil, web|null, android|null}]}, starters{role:[topicId]}, topics[{id, role, app: "both"|"web"|"android", place, title{en,fil}, steps{en[],fil[]}, keywords}]}`. `questions.json` = `[{role, app, ask, expect}]`, where `expect` is a topic id, `health`, `greeting`, `thanks` or `none`.

- [ ] `python scripts/check_guide.py` fails on: copies that differ, a missing language, an unknown place or starter, a web path missing from `routes.tsx`, an Android route missing from `MotivanceApp.kt`, an administrator topic, a duplicate id within one app, a topic no question covers, and any network or AI reference in the guide's code. `--write` copies web to Android.
- [ ] `python scripts/test_check_guide.py` proves each of those failures on altered input.

### Task 2: Web matcher

**Files:** Create `web/src/features/guide/match.ts`, `match.test.ts`.

**Produces:** `words(text): string[]`; `ask(role: GuideRole, text: string): Reply` where `Reply = {kind:'topic', topic, related} | {kind:'health'|'greeting'|'thanks'} | {kind:'none', related}`; `suggestions(role, placeId|null): Topic[]` (at most 4, the current place first); `placeAt(role, path): Place | null`.

**Scoring:** for each distinct non-filler word, the best match in a topic: title 3, keyword 2; times 1 if equal, 0.8 if one is a prefix of the other (4+ letters), 0.6 if one edit apart (5+ letters). Divide by the square root of how many topics that word matches. Confident when at least half the words match. Ties go to file order.

- [ ] Test replays every `questions.json` row with `app` of `web` or `both`; run, see it fail, implement, see it pass.

### Task 3: Web button and panel

**Files:** Create `web/src/components/MotiHead.tsx`, `web/src/features/guide/MotiGuide.tsx` (buttons, open state), `GuidePanel.tsx` (lazy; conversation). Modify `web/src/layout/Shell.tsx`, `web/src/locales/{en,fil}.json` (section `moti`). Test `web/tests/e2e/guide.spec.ts`.

- [ ] E2e on `/design/*`: ask, read the answer, open the page; Filipino; Escape returns focus; no button for the administrator; phone button hidden on scroll, in a conversation, on forms and in exercise mode; last item clear of the button; no network request while asking; axe clean at 1440 and 390 px.

### Task 4: Android matcher and content

**Files:** Create `android/core/domain/.../Guide.kt`, `android/app/.../data/local/GuideJson.kt`; tests `GuideTest.kt` (domain), `GuideContentTest.kt` (app, replays `questions.json`).

**Produces:** the same functions as Task 2 on `class Guide`, with `GuideReply` as a sealed interface.

### Task 5: Android button and sheet

**Files:** Create `android/app/.../feature/guide/GuideViewModel.kt`, `GuideScreens.kt`, `res/drawable/ic_moti_head.xml`; modify `MotivanceApp.kt`, both `strings.xml`. Tests `GuideRoutesTest.kt`, `GuideSheetTest.kt` (connected).

**Produces:** `internal fun guideShown(route: String, role: UserRole, signedIn: Boolean): Boolean`.

### Task 6: Documentation and full checks

- [ ] Update `WEB-DESIGN.md`, `UI-UX.md`, `PLAN.md` and the deferred device checks; write `docs/validation/MOTI-GUIDE.md` from executed results only. Run lint, typecheck, unit, build, bundle budget, layout e2e, and the Android build, lint and unit tests.
