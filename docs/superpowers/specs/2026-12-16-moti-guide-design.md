# Moti guide: an in-app help chatbot (design)

Date: 2026-12-16. Status: approved in conversation; the owner's two conditions are that no AI API is used, and that every role has it except the administrator.

## Intent

People should be able to ask "how do I..." and "where is..." inside Motivance and be taken to the right page, without asking staff. Moti, the mascot, answers. It must not get in the way of the existing screens.

## Goals

- The same guide on web and Android, for patients, therapists and schedulers.
- Short written answers in English and Filipino, with a button that opens the page.
- Typed questions and tappable suggestions, starting from the page the person is on.

## Non-goals and anti-goals

- **No AI API, model, key or network request.** Matching is ordinary code on the device.
- No medical advice. Health questions get a fixed reply pointing to the therapist, or to emergency help.
- No invented answer: with no match, Moti says so and offers the closest topics.
- Nothing typed is saved, logged or sent. It clears on sign-out and when the app or tab closes.
- Not in the administrator workspace, and not for signed-out visitors. The landing page is unchanged. An account with several roles gets the guide in its other workspaces.
- It never covers the camera exercise, an open conversation or a form.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | A static help page | Simplest, but not a chatbot, and people leave the page they need help with. |
| **B (chosen)** | Written topics in one shared file, matched by keywords in each app | Offline and predictable. It knows only what is written, so new features need new topics. |
| C | An AI service | Understands more phrasing, but has cost, privacy and accuracy risks. Ruled out by the owner. |

## Behaviour

- **Button.** Computers: Moti's head in the top bar. Phones, in both apps: a small round button above the bottom bar that slides away on scrolling down and returns on scrolling up.
- **Chat.** Computers: a panel at the lower right that leaves the page usable and its title and main action uncovered. Phones: a sheet from the bottom.
- **Roles.** A person is offered only topics for the workspace they are in. Answers match the app in use, because the apps differ (schedulers work on the web).
- **Matching.** Lower-case, strip accents and punctuation, drop filler words, then score topic titles and keywords in both languages. Below a threshold, offer the closest topics.

## Constraints

- `ADMIN-PARITY.md` does not apply: there is no administrator feature here.
- Accessible by keyboard and screen reader, at large text sizes and under reduced motion.
- The web's initial JavaScript stays inside its budget, so the panel loads on first use.

## Checks

Every topic has both languages; every button opens a real page for that role; both apps give the same answers to a shared list of questions; the guide's code makes no network call.

## Left to the builder

Topic wording, keyword lists, scoring weights, and the exact drawing of Moti's head (from the existing 2D Moti).
