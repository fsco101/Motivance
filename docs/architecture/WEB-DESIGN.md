# Web workspace design

The design direction for the web app (MOT-32). It extends the motion arc system in [UI-UX.md](UI-UX.md) to large screens; it is not a new brand. To review it, run the app and open `/design`, which shows every screen on sample data with real motion, or see the renders in [web-design](../validation/web-design/).

## The idea

A physical therapist measures a joint with a goniometer: a hinged protractor with a graduated scale. The workspace should feel like that instrument, precise and calm, rather than like a generic dashboard. The protractor is the one bold element. Everything around it stays quiet.

| Principle | What it means here |
| --- | --- |
| The measurement is the hero | Arcs and dials show real values. They are never decoration. |
| Spend boldness in one place | One memorable moment per page: the sign-in model person, the home fan. The rest is disciplined. |
| Built for a desk | Mouse, keyboard and a wide screen come first. Lists are data tables, not stacked phone cards. |
| Only interactive things rise | Panels stay flat. Only what opens something, like a stat card, lifts under the pointer. |
| Motion explains | Movement shows what changed or where you went. It is never the only signal. |
| Honest numbers | Show measured values only. No invented scores, and no comparison the data does not support. |

## What it deliberately avoids

The first version kept a slim icon rail, 48 px titles, 60 px numbers and lists sitting on the page. The owner reviewed it and said it read as a mobile design, so the workspace was rebuilt as a desktop application. The goniometer idea stays, in the sidebar's graduated edge and needle, the home fan and the care coverage arc.

| Mobile habit | Used here instead |
| --- | --- |
| Icon bar with stacked labels | A 240 px sidebar with a row per page, folding to icons below 1024 px |
| Oversized titles and figures | 26 px page titles and 30 px figures |
| Timelines and stacked cards for lists | Data tables with sticky headers, in panels with a toolbar and footer |
| Expanding a card to see more | A row selects, and its details open beside the table |
| 44 px touch-sized controls | 40 px controls and 32 px table actions, sized for a mouse |
| All-caps labels, eyebrows, middle-dot metadata, arrows on buttons | Sentence case, plain labels and two short lines instead of a joined string |

## Colour

The palette comes unchanged from `MotivanceTheme.kt`, so the two apps are recognisably one product. Tailwind's default palette is removed, so a colour outside this system cannot be used by accident.

| Token | Hex | Use |
| --- | --- | --- |
| Ink | `#0D2B36` | Text, the sidebar, hero surfaces |
| Lagoon | `#0E7C86` | Primary actions, measured values |
| Sprout / bright | `#1B7F45` / `#6FE08F` | A prescribed or reached range |
| Mist | `#F1F6F5` | Page ground |
| Tide | `#DCEFEC` | Tracks, tints, hover |
| Amber | `#E8A33D` | Caution and hold only, never success |

Web additions are Paper (raised surfaces), Slate (secondary text), Line (hairlines), Sprout deep (green text on its tint) and Alarm (destructive actions and errors).

## Type

| Face | Role | Why |
| --- | --- | --- |
| Bricolage Grotesque | Headings and the numbers people watch | Already the brand face on Android. Its optical sizing gives large numbers real character. |
| Atkinson Hyperlegible Next | Everything else | Designed so similar characters stay distinct. Its slashed zero is deliberate: when a value is clinical, 0 and O must never be confused. |

Both are self-hosted under the SIL Open Font License, with licences in `web/public/licenses/`. No font loads from a third party. Sizes follow the classical scale (12, 14, 16, 18, 21, 24, 36, 48, 60, 72), and text blocks stay under about 62 characters wide.

## Layout

```text
+-----------+------------------------------------------------+
| Motivance | Home > Patients > Ana     [English|Filipino] (DR)|
|           +------------------------------------------------+
| Workspace | Page title                         [One action] |
| > Home  --| One sentence of context                         |
|   Patients|                                                 |
|   Progress| [stat] [stat] [stat] [stat]                     |
|           | +---------------------------------------------+ |
|           | | Toolbar: search and filters                 | |
|           | | Table with a sticky header                  | |
|           | | Footer: count and Load more                 | |
|           | +---------------------------------------------+ |
+-----------+------------------------------------------------+
```

The sidebar and top bar stay in place while the page scrolls. The person can fold the sidebar to icons with Collapse menu at its foot, and it stays folded in that browser (#147). Below 1024 px it folds by itself and the button goes away. Folded, each icon names itself in a tooltip on hover and on keyboard focus, and the labels stay for screen readers. The graduated edge is deliberately faint and fine, texture rather than content, with the needle still marking the current page. Columns hide or stack before anything scrolls sideways. The content column is centred beside the sidebar, up to 1,600 px wide, so a wide screen has the same margin on both sides; the header bar and footer line up with it (#146). Within it, text and tables stay left aligned, because staff scan down a left edge. A wide page (tables, dashboards) uses the whole column; a page with little to put side by side, such as a single form or a step-by-step flow, uses `NarrowPage`, which centres its header and content together at up to 768 px. No page sets its own left-aligned width. A quiet footer under every workspace page carries the copyright and the prototype disclaimer. On a patient's phone it leaves room for the bottom bar.

**Building blocks.** `Panel` is the surface, with an optional title, toolbar and footer. `DataTable` lists records, with sorting, grouping and a selected row. `StatCard` shows one server count and opens the page that explains it. `BarList` compares a few counts, and `RangeBar` shows prescribed and measured range on the 0 to 180 degree scale.

**Dashboards.** Both open with stat cards, then what needs a decision, then the detail. Every figure is a real count. A share such as care coverage is calculated from those counts, and nothing is estimated or scored. Account roles can overlap, so roles are compared with separate bars rather than as parts of one whole.

## Public pages

Visitors reach the landing page at `/`; a signed-in account skips it and goes to its workspace. These two pages also work on a phone, as does the patient workspace. The staff workspaces start at 768 px.

- **Landing hero.** The headline rises word by word on load, the page's one orchestrated entrance; the lead, buttons, facts and demo follow it. Behind the demo, a goniometer scale (a tick every 5 degrees, a long one every 30) turns slowly as the hero scrolls away. It is masked at the top and bottom so it never crosses the header or the readouts, and phones leave it out. Moti, the care robot, raises its arm by itself as a 3D model, and anyone can take the hand and move it, by pointer or arrow keys. The app's measuring overlay is drawn over the model: the angle at the shoulder, the prescribed band, and the grab handle at the fingertips, placed from the model's projected shoulder and hand on every frame. The angle, the band and the repetition count respond using the same rule as the app. It is labelled as sample movement, and it stops playing when it leaves the screen or someone takes over. The model floats gently and turns its head toward its hand. It stops drawing when it is off screen, and under reduced motion it holds still. three.js and the model load after the page; until they arrive, and in a browser without WebGL, the 2D Moti stands in, with the same overlay and controls.
- **Moti, the mascot.** Moti is a small care robot, drawn from the owner's reference image (`MotiMascot.png`). It has a white shell with teal trim and a teal crown on its helmet. Its dark visor has glowing teal eyes, brows and a smile, and its eyes follow its own hand. It floats on an egg-shaped body with a teal lower shell, and a white medical cross sits in the light on its chest. Every Moti on the page, in the hero, the "Meet Moti" scene and the closing wave, is drawn from one 3D model, `web/public/models/moti.glb`, built from simple shapes by `npm run model:moti` (`web/scripts/build-moti-model.mjs`) in the same colours. A model made in Blender, Spline or an image-to-3D tool can replace that file if it keeps the node names the page moves: `Moti`, `Head`, `ArmRight` (pivoting at the shoulder, hanging down at rest) and `HandRight` (at the fingertips). The model is fetched once and shared by the three copies. Each copy draws only while it is on screen, floats and blinks now and then, and holds still under reduced motion. Each place draws its measuring overlay over the 3D arm from the arm's projected shoulder and hand. The 2D drawing, with its own `moti-*` tokens, stands in only while the model loads and in browsers without WebGL. The "Meet Moti" section after the hero plays one repetition as the page scrolls: start at rest, reach the target, return to count it. This is the app's counting rule, on the demo's sample target of 20 to 120 degrees. Moti raises its arm toward the steps beside it. From 1024 px the scene stays pinned while the scroll plays it; on a phone it plays as it passes. The current step is marked with `aria-current`, and the steps are plain text a screen reader can read in any state. Moti blinks only while on screen, and waves a few times beside the closing call to book. Moti makes no claim about the product. The whole Moti appears only on the public page; in the workspaces only its head appears, as the guide's logo (see [Moti's guide](#motis-guide)).
- **Landing content.** The page speaks to patients first: what Motivance does for them, how booking works, and the Android app, then the care team and the privacy facts in Android's own words. The three booking steps are numbered because they are a sequence, and each shows the product's real pieces at rest rather than an icon. There are no statistics, logos or quotes, because the product has none yet. The app section offers a link and QR code only when the app has an address, and otherwise says it is not in a store yet.
- **Landing progress, navigation and close.** A "See how you are doing" section shows the same four-week summary and trend chart a patient finds on their Progress page, on sample numbers counted back from today and labelled as a sample. The header (from 1024 px) and footer link to each section. The care-team section is three columns with a staff sign-in link, and the page ends with a call to book and the prototype disclaimer.
- **Progress pages.** Both the patient's and the therapist's Progress page open with the last four weeks: sessions in the last 7 days against the 7 before, active days, and a bar for each day whose height carries the count. A patient then sees days in a row; a therapist sees how long ago the last session was, with a caution after 7 quiet days. Each plan's panel states its latest and best range and the change since its first measured session before the charts. The summary has its own query, so filters and paging never change it.
- **Messages.** Patients and therapists each have a Messages page, reached from the sidebar and from an icon with an unread count beside the bell. The patient's phone layout has no room for a sixth tab, so there the icon is the way in. From 1024 px the conversations sit beside the open one; below that they take turns, with a back arrow. The reader's own messages are on the right in deep lagoon and the other person's on the left in tide, each with its time beneath, and "Seen" under the newest one read. A message that is still sending, or failed, says so in words and offers Try again and Discard; a failed one is outlined, never dimmed. The thread is a live log, so a screen reader hears each new message. A closed conversation loses its composer and says why. A line under every conversation tells patients that messages are not read around the clock. Photo or video, beside Send, opens the file chooser; a photo is shrunk at once, and a video is re-encoded while it plays through, with a percentage. A photo or video shows its preview in the thread and opens full size in a dialog; a video shows its length. After 15 days it says it has expired instead. A patient who agreed before media existed sees a short panel to allow photos and videos, and the therapist sees why they cannot attach yet. Shared progress and exercise plans show as cards with their figures and a link to the page they came from; daily reminders and finished sessions are quiet centred lines. Progress has Share in chat on the four-week panel and on each plan, and a patient's record has Send in chat beside each plan. A therapist can schedule the message they have written, and sees what is waiting above the box, with Remove.
- **Sign-up.** Four steps and an email code, in the same frame as sign-in, with the model person's arm rising as the steps pass. Like Android, Continue is always available, and a step shows what is wrong only after someone tries to leave it. Attention moves to each new step's heading, so a screen reader announces it.
- **Sign-in model person.** A dial read as a car speedometer, so the owner replaced it with a person. Their arm rests low, rises through a soft arc as the form is completed, and eases down on an error. The body is one set of curved anatomical outlines rather than capsules, so it reads as human. It shows the same character as the Android guide, in the same clothes.
- **Sign-in details.** Warns when Caps Lock is on, moves between sign-in and the two recovery steps with a short transition, and states the 15-minute sign-out for shared computers.

## Patient workspace

Patients are often on a phone, so this is the one workspace built for one. Below 768 px the header shows the page's title in full instead of the breadcrumb trail, and the English/Filipino choice moves into the account menu (#148). The sidebar gives way to a bottom bar, in reach of a thumb, and lists stack rather than sit in tables: a table cannot fit a phone without hiding the results. Above that it uses the same frame as the staff workspaces.

The next exercise is the page's one bold element, because it is what a patient came to do. Starting it opens the exercise in the browser: setup with the moving guide figure, the camera, then the session. A browser that cannot run the camera gets a dialog suggesting another browser or the mobile app, with a store link and QR code once the app has an address.

**The camera exercise (owner's decision, 2026-11-19; epic #142).** On a laptop the patient stands two or three metres back so the camera sees their whole body, so while the camera is live (the session and the camera check) the page goes into **exercise mode** (#149). In exercise mode the workspace sidebar, header and footer step aside; they are hidden, not removed, so the session keeps its state. The exercise takes the whole window in the dark session theme:

- a top bar with the exercise, its status, Full screen and Exit;
- the camera picture with the skeleton, as large as the screen allows;
- a panel beside it with the repetition count and the coach's instruction. Both are sized to read from across the room, at least three times body text: the count at `clamp(4.5rem, 9vw, 9rem)`, the instruction at `clamp(2.25rem, 4vw, 3.5rem)`;
- one bar of controls at the bottom that never scrolls away.

Space pauses or resumes for someone who walks up to the laptop, F toggles full screen, and the bar names both keys. "How repetitions are counted" opens in a dialog. Exit asks first while a side is being measured. At 1280 by 720 and wider nothing scrolls. On a phone the parts stack, and the bar follows the readings instead of covering them. Setup, the camera check's checklist and the results stay in the workspace, in two columns on a wide screen.

- the coach;
- Start, Pause and Finish;
- the side-switch card;
- the voice, finish-sound and recording switches;
- the celebration;
- the result page with the session video.

The guide figure is SVG animated with `motion`, and holds still under reduced motion. The layout follows the web's patient workspace rather than Android's screens; the features and the results are Android's.

My Schedule shows a month to find a date, and that date by the hour, so a session reads in its place in the day. Only dates with a session stand out. The bottom bar holds five, so Book leaves it for My Schedule, and stays on the pages that lead to it.

## Notifications

The bell sits in the header for patients, therapists and Schedulers, and opens a page rather than a popover, so it works the same on a phone and needs no second way of reading a list. Unread rows are tinted and bold, and say so to a screen reader. Opening one marks it read and goes to where the booking can be seen. An open page checks every minute, because nothing here is urgent enough to hold a connection open.

## Scheduler workspace

Home opens with the three figures, each leading to the page it counts. Under them are two short previews, side by side on a wide screen: the requests waiting for a decision, oldest first, and today's sessions (#153). Each shows its first five rows and a See all link with the full count, which opens the page already filtered. They read the same functions as those pages, so a preview never disagrees with its page. They replace a row of buttons that repeated the sidebar.

The workspace opens on three figures: pending requests, today's sessions and this week's utilization. Each opens the page it counted, already filtered, and the page says what utilization means. A share of nothing shows a dash rather than a zero.

A Scheduler works through a queue, so Requests is one dense table: filters above, the chosen booking and its history beside it, and every decision in a dialog that names the patient and the time. Search, filters, sorting and paging run on the server, because the table has to stay correct however many bookings exist.

The list can change under a Scheduler, so it never trusts what is on screen. A refused action always reloads the list. If the booking itself has changed, the dialog closes to show what happened. If only the choice is wrong, such as a therapist who has just become busy, it stays open with the updated choices. A selection counts only rows still pending, so the number in a bulk confirmation is the number that will change.

The confirmed schedule is the same kind of table as Requests, with exports beside the title. Attendance is marked in the table once a session has started, with both marks side by side, so correcting one is the same single action as making it. An export covers everything the filters match, not the page on screen, and the page says so. Its code loads only when someone exports, because it is by far the heaviest thing a Scheduler uses and most visits never need it.

A weekly course starts from the Schedule page. The dialog takes the patient, therapist, first session and number of weeks, then lists every date with what would stop it, so nothing is saved blind. The rest of a course can be cancelled from any of its sessions, in the details beside Requests.

The Calendar page keeps hours and rules together, with holidays and closures on tabs of their own. A closure or holiday that overlaps active bookings opens a second step listing each one, and it cannot save until every booking is rescheduled or cancelled. The time being closed is removed from the choices, so nobody can move a booking into it. Nothing is applied until the save, which either all happens or none of it does.

## Moti's guide

A help chat that says how to do things in Motivance and opens the right page. Every signed-in role has it except the administrator (the owner's decision).

- **No AI and no request.** Answers are written in advance in `features/guide/guide.json`, in both languages. `match.ts` finds one by comparing words, so the same question always gets the same answer. Nothing typed is saved or sent, and the chat says so.
- **Health questions.** For a patient, any word from the health list comes before everything else: the reply gives no advice, says to call the local emergency number if it is urgent, and opens Messages.
- **Out of the way.** From 768 px, Moti's head is one more 44 px button in the header. On a phone, where the header is full, it is a 52 px button above the bottom bar. It steps aside while someone scrolls down, and it is absent from booking forms, conversations, the assignment editor, exercises and the camera check. The footer leaves room for it. It is also absent in exercise mode.
- **The chat.** On a computer it is a panel in the lower right that leaves the page usable. On a phone it is a sheet that closes when it opens a page. Escape closes it and returns the focus. It loads the first time someone opens it.
- **Changing it.** A new feature needs a new answer. Edit the web's `guide.json`, run `python scripts/check_guide.py --write` to copy it to Android, and add a question to `shared/guide/questions.json`. The check fails if an answer names a page or a button its app does not have.

## Interaction

- **Stat cards.** A card lifts, a soft light follows the pointer, and it settles under a press. Keyboard focus gets the same emphasis as hover.
- **Details beside the table.** Selecting an account or exercise opens it next to the list, so a person keeps their place.
- **Shared transition.** A patient's avatar travels from their table row into the record.
- **Tables.** The whole row is a target, and a real button in the row serves keyboards.
- **Toasts.** Results appear at the top right, just below the top bar, so they never cover the account menu or the page's main action.
- **Dialogs.** Every consequential change names the record in a confirmation, using the same words as Android.

## Motion

All timing lives in `web/src/motion/tokens.ts`; no screen sets its own. The character is a goniometer needle: it travels quickly, passes its mark slightly and settles.

| Token | Value | Use |
| --- | --- | --- |
| `needle` spring | stiffness 170, damping 15 | Readings: dials, the sidebar marker, filter markers |
| `press` spring | stiffness 520, damping 34 | Things under the pointer, with no wobble |
| `layout` spring | stiffness 340, damping 36 | Things changing size or place |
| `quick`, `standard`, `slow`, `sweep` | 140, 220, 340, 900 ms | Fades, page changes, disclosures, arc draws |

Page changes follow navigation depth, as on Android: deeper slides in from the end edge, back from the start edge, sideways only fades.

Motion is restrained on purpose. Lists do not animate on every refresh. Administrator pages move less than therapist pages, because they are denser and used for longer.

The public landing page is the one exception to the token rule. It uses GSAP and ScrollTrigger for animation tied to scroll position, and Lenis for smooth wheel scrolling on GSAP's clock. Touch keeps the phone's native scroll, and section links glide to their anchors. These are scoped to the landing page through `gsap.matchMedia`, and are reverted when it unmounts. Under reduced motion there is no Lenis, no pinning and no entrance: the page loads in its final state, with Moti at the target and every step shown.

Animations use transform and opacity, with two exceptions that do not disturb the rest of the page: SVG arc strokes draw by their dash offset, and a card expanding in place animates its height. `prefers-reduced-motion` removes all movement and shows final values at once.

## Accessibility

WCAG 2.1 AA, checked with axe on every screen. Every interactive thing works by keyboard, including both ends of the range arc, which are real sliders. Charts have a table alternative. Colour never carries meaning alone.

Motion's press gesture has two side effects worth knowing. It makes the element focusable, so a card surface sets `tabIndex={-1}` and leaves the tab stops to the link and buttons inside it. It also turns Enter into a pointer press, so a button that opens a Radix menu passes `press={false}`, or the menu opens and closes at once.

## Charts tell the truth

Progress charts show range of motion, which is the difference between two angles. An early draft drew the prescribed band behind that line, but the band holds absolute angles, so a line inside it would have looked on target without showing that. The band was removed, matching Android. Gaps in a line stay gaps, and nothing is smoothed.

## Known limits

- The launch theme is light only.
- Below 1024 px, account and exercise details open under the table rather than beside it.
- The therapist Exercises page is not designed yet; it arrives with MOT-41.
