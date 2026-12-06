# Build plan: 036-same-year-phone

Translated from specs/036-same-year-phone/tasks.md for subagent-driven-development's task-brief script.

### Task 1: Measure the baseline: run `npm ci` and `npm test` on the untouched branch and record the suite and test counts in the build ledger; change no file (T001)

**Files:**
None — measurement only; no file is created or changed (the counts go in the build ledger, not a repo file).

**Requirements:**
None — setup.

**From tasks.md:**
> ## Phase 1: Setup

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Setup task — no story. Establishes the baseline that T030 compares against (research.md R13: "Measure the baseline before building.").

---

### Task 2: [P] Add Same year's strings and wording functions to `tl/timelineWording.js`: "Generations", "Same year", "Whole year" lines ("The whole of <year>", "<Month> <year>", "See whole year"), "Nothing saved for <period>", "Not born yet", "Died in <year>", "Couldn't load · Try again", loading, no-photos, nothing-yet, "<name>: N memories →", "<name>: and N more", "Back to highlights", "Show all three" and its form for two, "Sometime in <year>", the at-least-one-person note, area and map labels; extend `tl/__tests__/timelineWording.test.js` so the forbidden occasion words cover them (T002)

**Files:**
`src/components/timeline/timelineWording.js` (`tl/timelineWording.js`); `src/components/timeline/__tests__/timelineWording.test.js`.

**Requirements:**
None — setup. (Defines wording strings only; the behaviors that display them, and their FR/SC ids, are tested where they are consumed — e.g. FR-026/FR-027 gap wording in Task 3/Task 11/Task 23, FR-014/FR-016 count lines in Task 4/Task 17, FR-003's at-least-one note in Task 8/Task 11, FR-012's map/area labels in Task 29.)

**Depends on:** T001

**From tasks.md:**
> ## Phase 2: Foundational (blocks every story)

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story.

---

### Task 3: Create `sy/sameYearModel.js`, the presence and gap rules of `data-model.md`: shown people (`only`, else chosen columns with a person), choosing with at least one kept and all chosen again when none is left (FR-003), has-something for a year and a month (memories or life events, "Born" included), listed years newest first and the previous and next one (FR-004, FR-005, FR-024), and the gap wording in the stated order including no birth year and death year without a birth year (FR-026, FR-027); civil dates only, test also under a negative UTC offset (T003)

**Files:**
`src/components/timeline/sameYear/sameYearModel.js` (`sy/sameYearModel.js`); test under `sy/__tests__/`.

**Requirements:**
- FR-003: "On Same year, tapping a face MUST choose or leave out that person. Any one, two or three MUST be possible; the last chosen person MUST stay chosen, with a note saying at least one stays selected. All MUST be chosen at first."
- FR-004: "The list of years MUST show, newest first, each year in which a chosen person has something, with a card for each chosen person (picture, face, count). Each person MUST keep their own column under their face; cards MUST NOT grow or move when others are left out."
- FR-005: "A card holding something MUST show even for a year after that person's death."
- FR-024: "‹ › beside the year, and a sideways swipe on the list, MUST go to the previous or next year in which a chosen person has something. A different year MUST open on its whole year unless a month of it was picked."
- FR-026: "A person's row and part of the year page MUST distinguish: "Nothing saved for <period>"; "Not born yet", with no age; "Died in <year>" for a year after the year they died; still loading; and "Couldn't load · Try again". Their card on the list of years MUST say "Not born yet", "Died in <year>", loading or "Couldn't load · Try again"; where they simply have nothing saved it is an empty box with no words (owner, 2026-12-04). Anything dated in such a year MUST still show. Someone with memories but no photos or videos in the period MUST have their row say so."
- FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of years, the year page or the calendar. "There is nothing yet" MUST be said only when every chosen person has loaded."
- SC-004: "No relative who was not born, had died, or whose information failed to load is ever shown as having done nothing." (not cited by id on this task's line in tasks.md; added here because this is the task that implements the gap-wording rules SC-004 measures.)

**Data model:**
> ## Has something
>
> A year or month has something for a person when it holds a visible memory or a life event dated in it.
> A row of the overview with `momentCount > 0` or a milestone has something.

> ## Gap wording, in this order
>
> 1. overview or year failed: "Couldn't load · Try again"
> 2. still loading: loading
> 3. has something: the content ("Died in {year}" beside it when after the death year; the photo row says
>    there are no photos when there are none)
> 4. birth year known and the year before it: "Not born yet", no age
> 5. death year known and the year after it: "Died in {year}"
> 6. otherwise: "Nothing saved for {period}"

**Depends on:** T002

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story (its rules are consumed by US1, US4 and others).

---

### Task 4: Extend `sy/sameYearModel.js` for the open year: a person's photos and videos in date order from January with year-only last, stored order within a memory and no voice notes (FR-009); selection per person that wraps and survives a month change when still present (FR-010); the first large person (reader, else first shown with a photo); month groups with "Sometime in <year>", the item placement table, column order on the same date, count lines and per-person "and N more" (FR-013 to FR-016, FR-018) (T004)

**Files:**
`src/components/timeline/sameYear/sameYearModel.js` (`sy/sameYearModel.js`, extended); test under `sy/__tests__/`.

**Requirements:**
- FR-009: "Each row MUST show face, name, age that year, memory count and every photo and video of the shown period that the viewer may see, from January to December, year-only memories last. No age MUST show for a year before the birth year."
- FR-010: "‹ › on the large photo MUST move within one person's photos and wrap at the ends. Each row MUST keep its own selection. Tapping a face or name in a row MUST make the large photo theirs, or say why they have none. At first it MUST be the reader's, or, if the reader has none or is not chosen, the first chosen person's who has one."
- FR-013: "The list MUST show highlights under month headings, January to December, each with its owner's face and name. Which memories are highlights MUST be the same as on a person's own year page."
- FR-014: "A month, or "Sometime in <year>", in which a person has memories but no highlight MUST show their face and a count line ("Sami: 2 memories →") that opens their full list there."
- FR-015: "A memory dated only to the year MUST be under "Sometime in <year>" and in no month. Every date MUST show at its stored precision and never shift with time zone."
- FR-016: "For each person with memories beyond those shown, the list MUST offer "<name>: and N more", listing all of that person's memories of the year by month, with **Back to highlights**. That list MUST be as on a person's own year page: no reason labels and no "Not for me" there (owner, 2026-12-04)."
- FR-018: "Tapping a memory's or trip's row MUST make its first photo its owner's shown photo, keeping all of the period's photos, and changing the shown month if needed. A year-only row returns to the whole year. A row with no photos makes its owner current and says there are none."

**Data model:**
> ## Where a listed item sits
>
> | Item | Month |
> |---|---|
> | Memory | its own date's month; year precision: "Sometime in {year}" |
> | Life event | its date's month; year precision: "Sometime in {year}" |
> | Trip | the month it starts |
> | Count line | any group where a person has memories and no highlight item |
>
> Within a month, items are in date order; on the same date, in column order.

> `selection` | per person, the chosen photo; and whose photo is large

**Depends on:** T003

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story (consumed by US1, US2).

---

### Task 5: [P] Create `tl/timelineChanges.js` (announce a write, subscribe, unsubscribe) and make `tl/useTimelineData.js` refetch every cached year, keeping what is shown meanwhile, when another source announces; `screens/TimelineScreen.js` announces after its own writes (research R7); test in `tl/__tests__/useTimelineData.test.js` (T005)

**Files:**
`src/components/timeline/timelineChanges.js` (new); `src/components/timeline/useTimelineData.js` (changed); `src/screens/TimelineScreen.js` (changed); `src/components/timeline/__tests__/useTimelineData.test.js`.

**Requirements:**
None — setup. (Research R7: a write in Generations or Same Year would leave the other stale; `timelineChanges` is the fix, consumed by FR-020/FR-029-style "stay current" behavior tested in Task 6 and Task 26.)

**Contract:**
> `components/timeline/useTimelineData.js` | refetches cached years when `timelineChanges` announces a write | Generations

> `screens/TimelineScreen.js` | the Generations · Same year switch; the line rooted at the reader with a chosen depth; mounts Same Year; announces writes; horizontal-swipe helper moves to `timelineSwipe.js` | Generations, year page, Jump to a year

**Depends on:** T001

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story. Also see `research.md` R7 and R8 ("Staying current").

---

### Task 6: Create `sy/useSameYearData.js`: the line (reuse `useLifelineChain`), the reader's overview and one per column, and for the open year `highlights` and `all` for each shown person; a status per person, year and view; `null` (404) counts as failed and drops that person's cache; a failed refresh otherwise keeps what is shown; retry per person; superseded answers ignored; refetch on a `timelineChanges` announcement and on a `refresh()` call (research R2, R3, R8; FR-027, FR-030) (T006)

**Files:**
`src/components/timeline/sameYear/useSameYearData.js` (new); test under `sy/__tests__/`.

**Requirements:**
- FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of years, the year page or the calendar. "There is nothing yet" MUST be said only when every chosen person has loaded."
- FR-030: "Nothing on the page — counts, highlights, photos, map places, calendar counts, opened memories — may come from memories the viewer is not allowed to see. When what may be shown cannot be determined, nothing partial is shown for that person (FR-026)."

**Contract:**
> Overview, each person | `GET /lifeline` (reader), `GET /lifeline/{personId}` | years, `momentCount`, `previewMedia`, `milestones`, birth and death year

> Open year, each person | `GET /lifeline/{personId or me}/year/{year}?view=highlights` and `view=all` | as `033`

**Data model:**
> ## Per person
>
> | Read | Status | Used for |
> |---|---|---|
> | overview | loading / ready / failed | list of years, cards, calendar, birth and death year |
> | open year, highlights | loading / ready / failed | list |
> | open year, all | loading / ready / failed | photos, map, count lines, full list |

**Depends on:** T003, T005

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story. Also see `research.md` R2 ("A person's year: two reads"), R3 ("The family line") and R8 ("Staying current").

---

### Task 7: [P] Create `sy/useSameYearPlace.js`: the "held while the app is open" table of `data-model.md` and its transitions (choose by column, open year, open one card, pick and clear a month, show all for a person, show one person, open one memory at a time, a different year opening on its whole year) (FR-006, FR-023, FR-024, FR-029) (T007)

**Files:**
`src/components/timeline/sameYear/useSameYearPlace.js` (new); test under `sy/__tests__/`.

**Requirements:**
- FR-006: "Tapping a year MUST open it for the chosen people. Tapping a card MUST open it showing only that person, with a way back to everyone chosen."
- FR-023: "Picking a month, from the calendar or a month heading, MUST scroll the list to it and limit the large photo, rows and map to it; the list MUST keep the whole year. **See whole year**, or tapping the picked month's heading again, MUST restore the whole year."
- FR-024: "‹ › beside the year, and a sideways swipe on the list, MUST go to the previous or next year in which a chosen person has something. A different year MUST open on its whole year unless a month of it was picked."
- FR-029: "While the app stays open, Generations or Same year, each side's family line, the person chosen on Generations, the chosen people, the year, month, person shown alone or "and N more", open memory and scroll position MUST survive switching tabs, opening in the Journal and going back to the list. Generations and Same year MUST each keep their own place."
- SC-005: "After opening something in the Journal and coming back, the reader is at the same place." (not cited by id on this task's line; added here as the state container that SC-005 depends on.)

**Data model:**
> ## Held while the app is open
>
> | Name | Holds |
> |---|---|
> | `mode` | `generations` (at start) or `sameYear` |
> | `lineage` and `window` | the mother/father choices and which three steps are the columns; Generations and Same year each keep their own |
> | `depth` (Generations) | the one chosen place in the line; 0, the reader, at start; if a switch leaves that place with nobody, the deepest place below it that has a person |
> | `chosen` | per column, chosen or not; at least one column with a person is chosen |
> | `year`, `month` | the open year, and a picked month or none |
> | `only` | one column shown alone, or none |
> | `showAllFor` | the column whose full list is open ("and N more"), with a starting month |
> | `openEntryId` | the one open memory |
> | `selection` | per person, the chosen photo; and whose photo is large |
> | `tab` | `photos` or `map` |
> | `dismissed` | picks dismissed on this page, by dismiss key |
> | scroll offsets | the list of years and the year's list |
>
> **Shown people** = `only` if set, otherwise the chosen columns that have a person.

**Depends on:** T003

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Foundational task — no story.

---

### Task 8: [P] [US7] Rework `tl/PeopleRail.js` into three equal columns joined by a line, the existing up-and-down mother/father switch on the line between two faces (it picks the left-hand person's parent for the right-hand place), a set of chosen columns passed in, each chosen face with ring and tick and the others dimmed, the name and life years below when asked for, a window that can be controlled, further and nearer generations, fewer than three people, and the at-least-one note passed in (FR-002, FR-003, FR-033, research R4); update `tl/__tests__/PeopleRail.test.js` only where the new arrangement requires; prototype states `years-two`, `years-one`, `generations` (T008)

**Files:**
`src/components/timeline/PeopleRail.js` (`tl/PeopleRail.js`, reworked); `src/components/timeline/__tests__/PeopleRail.test.js` (updated only where required).

**Requirements:**
- FR-002: "Generations and Same year MUST each show three people of one family line starting from the reader, with the existing way further back. A line MUST join the faces, with the mother or father switch on it **between** two faces; it chooses which parent of the left-hand person takes the right-hand place, and the places beyond follow that choice. All faces MUST stay on the row whatever is tapped."
- FR-003: "On Same year, tapping a face MUST choose or leave out that person. Any one, two or three MUST be possible; the last chosen person MUST stay chosen, with a note saying at least one stays selected. All MUST be chosen at first."
- FR-033: "On Generations exactly one person MUST be chosen, the reader at first. Tapping a face MUST show that person's years without moving or removing any face. The chosen face MUST carry a ring and a tick and the others be dimmed, as on Same year. Their name and life years stay below the row. Choosing another parent for the chosen person's place MUST show the new person's years."
- SC-002: "On Same year, any combination of one, two or three people is reached in at most three taps from any other." (not cited by id on this task's line; added here because this is the task implementing the tap-to-choose mechanic SC-002 measures.)
- SC-008: "No tap on a face ever removes another face from the row." (not cited by id; this is the task that keeps every face on the row regardless of taps.)
- User Story 7, Scenario 1: "Given Generations with Nadia chosen, When she taps Sami's face, Then Sami's years show, the three faces stay where they were, Sami's has a ring and a tick and the others are dimmed."
- User Story 7, Scenario 2: "Given the switch between Nadia and the second face, When she chooses the mother, Then her mother takes the second place and the third place follows her mother's line."
- User Story 7, Scenario 3: "Given the switch between the second and third faces, When she chooses the grandmother, Then Hana takes the third place."
- User Story 1, Scenario 3: "Given only Yusuf is chosen, When she taps his face, Then he stays chosen and a short note says at least one person stays selected."

**Contract:**
> `components/timeline/PeopleRail.js` | reworked: equal columns, a line, the switch between faces, one or many chosen | `Gateway`, which uses its name helper

**Data model:**
> `lineage` and `window` | the mother/father choices and which three steps are the columns; Generations and Same year each keep their own

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `years-two`: `docs/sskit/036-same-year-phone/prototype/phone-v2-years-two.png`
- `years-one`: `docs/sskit/036-same-year-phone/prototype/phone-v2-years-one.png`
- `generations`: `docs/sskit/036-same-year-phone/prototype/phone-v2-generations.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T002

**From tasks.md:**
> ## Phase 3: User Story 7 - Faces that stay, and one look (P1)
>
> **Test on its own**: on Generations tap each face and switch; a year with one picture keeps two empty boxes.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 7 - Faces that stay, and one look (P1). Also see `research.md` R4 and R12.

---

### Task 9: [P] [US7] Create `tl/YearCard.js` (year circle colours by position, one-size picture place through `DerivativeImage` with face mark and count, empty box with optional words and action) and make `tl/YearList.js` draw three places a row with it, pictures from the left and never stretched, a plain first place when a counted year has no preview picture; its loading, failed, empty states and tapping stay (FR-034, research R15); update `tl/__tests__/YearList.test.js` for the new look; prototype states `generations`, `generations-father` (T009)

**Files:**
`src/components/timeline/YearCard.js` (new); `src/components/timeline/YearList.js` (changed); `src/components/timeline/__tests__/YearList.test.js`.

**Requirements:**
- FR-034: "Each year on Generations MUST have three places of one size, the size of a Same year card. Pictures fill them from the left and never grow; a place with no picture MUST show an empty box. The first place MUST carry the person's face mark and the year's memory count, also when the year has no picture. Year circles, picture sizes and empty boxes MUST look the same on Generations and Same year, in several circle colours as pictured (owner, 2026-12-04: this binds the look)."
- User Story 7, Scenario 4: "Given a year with one picture, Then it keeps one place's size and the other two places show an empty box."
- User Story 7, Scenario 5: "Given both sides, Then the year circles, picture sizes and empty boxes look the same."

**Contract:**
> `components/timeline/YearList.js` | three places a row through `YearCard`, empty boxes, coloured circles | its loading, failed and empty states stay

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `generations`: `docs/sskit/036-same-year-phone/prototype/phone-v2-generations.png`
- `generations-father`: `docs/sskit/036-same-year-phone/prototype/phone-v2-generations-father.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T001

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 7 - Faces that stay, and one look (P1). Also see `research.md` R15 ("One look for both lists").

---

### Task 10: [US7] In `screens/TimelineScreen.js` root Generations' line at the reader: keep a chosen depth, show that person's years without moving any face, pass the path above them to their year reads, keep that depth chosen when a switch changes the person there, or choose the nearest person still on the row below it when the new line is too short, and make a parent offered by `tl/Gateway.js` choose that face and bring it into view (FR-002, FR-033, FR-035, research R14); add `screens/__tests__/TimelineScreen.faces.test.js` and update `033`'s screen tests only where they assert the old restarting row (T010)

**Files:**
`src/screens/TimelineScreen.js`; new test `src/screens/__tests__/TimelineScreen.faces.test.js`; updates to `033`'s existing screen tests under `src/screens/__tests__/` only where they assert the old restarting row (exact filenames not given in tasks.md).

**Requirements:**
- FR-002: "Generations and Same year MUST each show three people of one family line starting from the reader, with the existing way further back. A line MUST join the faces, with the mother or father switch on it **between** two faces; it chooses which parent of the left-hand person takes the right-hand place, and the places beyond follow that choice. All faces MUST stay on the row whatever is tapped."
- FR-033: "On Generations exactly one person MUST be chosen, the reader at first. Tapping a face MUST show that person's years without moving or removing any face. The chosen face MUST carry a ring and a tick and the others be dimmed, as on Same year. Their name and life years stay below the row. Choosing another parent for the chosen person's place MUST show the new person's years."
- FR-035: "Choosing a parent's life offered on a year page MUST make that parent the chosen face in the same row."
- User Story 7, Scenario 6: "Given a parent's life offered on a year page, When she chooses it, Then that parent is the chosen face in the same row, and nobody disappears from it."
- Edge case: "A switch on Generations leaves the chosen place with nobody (the new line is shorter): the nearest person still on the row, going back towards the reader, becomes the chosen one."

**Contract:**
> `screens/TimelineScreen.js` | the Generations · Same year switch; the line rooted at the reader with a chosen depth; mounts Same Year; announces writes; horizontal-swipe helper moves to `timelineSwipe.js` | Generations, year page, Jump to a year

**Data model:**
> `depth` (Generations) | the one chosen place in the line; 0, the reader, at start; if a switch leaves that place with nobody, the deepest place below it that has a person

**Depends on:** T005, T008, T009

**From tasks.md:**
> **Test on its own**: on Generations tap each face and switch; a year with one picture keeps two empty boxes.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 7 - Faces that stay, and one look (P1). Also see `research.md` R14 ("Why faces disappear today, and the fix").

---

### Task 11: [P] [US1] Create `sy/SameYearYears.js`: listed years with a card per shown person under their column, drawn with `tl/YearCard.js`; an unchosen column stays empty and cards never grow; "Not born yet", "Died in", loading and "Couldn't load · Try again" cards, an empty box with no words only where a loaded person has nothing saved; "Try again" for the whole list when the reader's line cannot load; "nothing yet" only when every chosen person has loaded; tapping the year or one card (FR-004 to FR-006, FR-026, FR-027, FR-034); prototype states `years`, `years-gaps` (T011)

**Files:**
`src/components/timeline/sameYear/SameYearYears.js` (new).

**Requirements:**
- FR-004: "The list of years MUST show, newest first, each year in which a chosen person has something, with a card for each chosen person (picture, face, count). Each person MUST keep their own column under their face; cards MUST NOT grow or move when others are left out."
- FR-005: "A card holding something MUST show even for a year after that person's death."
- FR-006: "Tapping a year MUST open it for the chosen people. Tapping a card MUST open it showing only that person, with a way back to everyone chosen."
- FR-026: "A person's row and part of the year page MUST distinguish: "Nothing saved for <period>"; "Not born yet", with no age; "Died in <year>" for a year after the year they died; still loading; and "Couldn't load · Try again". Their card on the list of years MUST say "Not born yet", "Died in <year>", loading or "Couldn't load · Try again"; where they simply have nothing saved it is an empty box with no words (owner, 2026-12-04). Anything dated in such a year MUST still show. Someone with memories but no photos or videos in the period MUST have their row say so."
- FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of years, the year page or the calendar. "There is nothing yet" MUST be said only when every chosen person has loaded."
- FR-034: "Each year on Generations MUST have three places of one size, the size of a Same year card. Pictures fill them from the left and never grow; a place with no picture MUST show an empty box. The first place MUST carry the person's face mark and the year's memory count, also when the year has no picture. Year circles, picture sizes and empty boxes MUST look the same on Generations and Same year, in several circle colours as pictured (owner, 2026-12-04: this binds the look)."
- SC-004: "No relative who was not born, had died, or whose information failed to load is ever shown as having done nothing." (not cited by id on this task's line; added because this task renders those gap states on the cards.)
- User Story 1, Scenario 1: "Given the Timeline tab, When Nadia taps Same year, Then all three are chosen and each year in which any of them has something shows a card for each, with picture, face and count."
- User Story 1, Scenario 2: "Given all three are chosen, When she taps Sami's face, Then his column is empty, the other cards keep their size and place, and a year in which only Sami had something is not listed."
- User Story 1, Scenario 3: "Given only Yusuf is chosen, When she taps his face, Then he stays chosen and a short note says at least one person stays selected."

**Data model:**
> ## Gap wording, in this order
>
> 1. overview or year failed: "Couldn't load · Try again"
> 2. still loading: loading
> 3. has something: the content ("Died in {year}" beside it when after the death year; the photo row says
>    there are no photos when there are none)
> 4. birth year known and the year before it: "Not born yet", no age
> 5. death year known and the year after it: "Died in {year}"
> 6. otherwise: "Nothing saved for {period}"

> ## Per person
>
> | Read | Status | Used for |
> |---|---|---|
> | overview | loading / ready / failed | list of years, cards, calendar, birth and death year |

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `years`: `docs/sskit/036-same-year-phone/prototype/phone-v2-years.png`
- `years-gaps`: `docs/sskit/036-same-year-phone/prototype/phone-v2-years-gaps.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T002, T004, T009

**From tasks.md:**
> ## Phase 4: User Story 1 - Getting in and choosing who (P1)
>
> **Test on its own**: switch to Same year, choose three, two and one person, check cards and years.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 1 - Getting in and choosing who (P1).

---

### Task 12: [US1] Create `sy/SameYear.js` (the reworked `PeopleRail` with any number chosen, by column, and the list of years for now) and add the **Generations · Same year** switch to the top of the list of years in `screens/TimelineScreen.js`; the tab opens on Generations; Same Year is mounted on first use and then only hidden, so each side keeps its place and scroll; refresh on tab focus (FR-001, FR-002, FR-003, FR-029); add `screens/__tests__/TimelineScreen.sameYear.test.js`; `033`'s screen tests pass unchanged; prototype state `generations` (T012)

**Files:**
`src/components/timeline/sameYear/SameYear.js` (new); `src/screens/TimelineScreen.js`; new test `src/screens/__tests__/TimelineScreen.sameYear.test.js`.

**Requirements:**
- FR-001: "The Timeline tab MUST carry a switch **Generations · Same year** at the top of its list of years. Same age MUST NOT be offered. The tab MUST still open on Generations with the reader's own years (`033` FR-001)."
- FR-002: "Generations and Same year MUST each show three people of one family line starting from the reader, with the existing way further back. A line MUST join the faces, with the mother or father switch on it **between** two faces; it chooses which parent of the left-hand person takes the right-hand place, and the places beyond follow that choice. All faces MUST stay on the row whatever is tapped."
- FR-003: "On Same year, tapping a face MUST choose or leave out that person. Any one, two or three MUST be possible; the last chosen person MUST stay chosen, with a note saying at least one stays selected. All MUST be chosen at first."
- FR-029: "While the app stays open, Generations or Same year, each side's family line, the person chosen on Generations, the chosen people, the year, month, person shown alone or "and N more", open memory and scroll position MUST survive switching tabs, opening in the Journal and going back to the list. Generations and Same year MUST each keep their own place."
- User Story 1, Scenario 7: "Given she switches back to Generations, Then the person chosen there and her place are as she left them."

**Contract:**
> `screens/TimelineScreen.js` | the Generations · Same year switch; the line rooted at the reader with a chosen depth; mounts Same Year; announces writes; horizontal-swipe helper moves to `timelineSwipe.js` | Generations, year page, Jump to a year

**Data model:**
> `mode` | `generations` (at start) or `sameYear`

> `chosen` | per column, chosen or not; at least one column with a person is chosen

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `generations`: `docs/sskit/036-same-year-phone/prototype/phone-v2-generations.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T006, T007, T011, T010

**From tasks.md:**
> **Test on its own**: switch to Same year, choose three, two and one person, check cards and years.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 1 - Getting in and choosing who (P1).

---

### Task 13: [P] [US2] Add an optional `onIndexChange` to `components/journal/FullScreenMediaViewer.js`, called as the reader moves, and make `tl/YearMedia.js` pass a video's `url` as `serverUrl` so a video plays full screen on a person's own year page (FR-032, research R5); test both in `tl/__tests__/YearMedia.test.js` and a viewer test (T013)

**Files:**
`src/components/journal/FullScreenMediaViewer.js`; `src/components/timeline/YearMedia.js` (`tl/YearMedia.js`); test `src/components/timeline/__tests__/YearMedia.test.js`; plus an unnamed test for the viewer itself (tasks.md says only "a viewer test", no path given).

**Requirements:**
- FR-032: "A video opened full screen MUST play, on Same Year and on a person's own year page (owner, 2026-12-04: the existing page is repaired with this feature)."

**Contract:**
> `components/journal/FullScreenMediaViewer.js` | optional `onIndexChange(index)` | every viewer of photos and videos

> `components/timeline/YearMedia.js` | passes a video's `url` to the full-screen player as `serverUrl` (FR-032) | photos on the year page

**Depends on:** T001

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1) (it is tagged [US2], though its repair also benefits a person's own year page directly, per the Assumptions/owner note in FR-032). Also see `research.md` R5 ("The photo area").

---

### Task 14: [US2] Create `sy/SameYearPhotos.js`: large photo or video sized from the window height (between 140 and 220 points, half when a memory is open), a video showing its poster with a play symbol, with owner face and name, the memory's title and date, position and ‹ › within that person; a horizontally virtualised row per shown person with face, name, age (none before birth or without a birth year), memory count and the row's gap or no-photos wording; tapping a face or name; full screen over that person's photos only, a video alone with `serverUrl`, caption saying whose, closing keeps the last viewed (FR-008 to FR-011); footer with the shown period; prototype states `year`, `year-two`, `photo`, `no-photos` (T014)

**Files:**
`src/components/timeline/sameYear/SameYearPhotos.js` (new).

**Requirements:**
- FR-008: "The page MUST show **‹ Years**, the year with ‹ ›, one large photo or video with its owner's face and name, position and ‹ ›, a row for each chosen person, the shown period, **Photos | Map**, and the list beneath, which scrolls while the rest stays."
- FR-009: "Each row MUST show face, name, age that year, memory count and every photo and video of the shown period that the viewer may see, from January to December, year-only memories last. No age MUST show for a year before the birth year."
- FR-010: "‹ › on the large photo MUST move within one person's photos and wrap at the ends. Each row MUST keep its own selection. Tapping a face or name in a row MUST make the large photo theirs, or say why they have none. At first it MUST be the reader's, or, if the reader has none or is not chosen, the first chosen person's who has one."
- FR-011: "Tapping the large photo or video MUST open it in the app's full-screen viewer, moving only through that person's photos of the shown period (a video opens on its own), with a caption saying whose it is. Closing MUST leave the photo last viewed as the large photo."
- SC-001: "For every photo, map place and listed item, a reader can say whose it is without tapping." (not cited by id on this task's line; added because this task is where every photo carries its owner's face and name.)
- User Story 2, Scenario 2: "Given the large photo is Sami's last of the period, When she presses ›, Then Sami's first photo shows."
- User Story 2, Scenario 3: "Given she chose Yusuf's third photo, When she steps through her own and then taps Yusuf's name, Then his third photo shows."
- User Story 2, Scenario 4: "Given the large photo is Nadia's second, When she taps it, Then it fills the screen with a position and a caption saying whose it is; moving stays within her photos; closing leaves the one last viewed as the large photo."

**Data model:**
> `selection` | per person, the chosen photo; and whose photo is large

> ## Per person
>
> | Read | Status | Used for |
> |---|---|---|
> | open year, all | loading / ready / failed | photos, map, count lines, full list |

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `year`: `docs/sskit/036-same-year-phone/prototype/phone-year.png`
- `year-two`: `docs/sskit/036-same-year-phone/prototype/phone-year-two.png`
- `photo`: `docs/sskit/036-same-year-phone/prototype/phone-photo.png`
- `no-photos`: `docs/sskit/036-same-year-phone/prototype/phone-no-photos.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T004, T007, T013

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1).

---

### Task 15: [P] [US2] Add an optional `initialGroupKey` to `tl/ShowAllList.js` that opens it at that month; `tl/__tests__/ShowAllList.test.js` passes unchanged plus a new case (T015)

**Files:**
`src/components/timeline/ShowAllList.js` (`tl/ShowAllList.js`); `src/components/timeline/__tests__/ShowAllList.test.js`.

**Requirements:**
None — setup. (Enables FR-014/FR-016's count-line jump-to-month, tested in Task 17.)

**Contract:**
> `components/timeline/ShowAllList.js` | optional `initialGroupKey` | one person's year page

**Data model:**
> `showAllFor` | the column whose full list is open ("and N more"), with a starting month

**Depends on:** T001

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1).

---

### Task 16: [P] [US2] Move the dismissed placeholder of `tl/HighlightList.js` to `tl/DismissedPlaceholder.js` without changing behaviour; `HighlightList`'s tests pass unchanged (T016)

**Files:**
`src/components/timeline/HighlightList.js` (`tl/HighlightList.js`, placeholder removed); `src/components/timeline/DismissedPlaceholder.js` (new, moved).

**Requirements:**
None — setup. (Pure move/refactor; enables FR-020's shared dismissed-placeholder rendering, tested in Task 25/Task 26.)

**Contract:**
> `components/timeline/HighlightList.js` | its dismissed placeholder moves to `DismissedPlaceholder.js` | one person's year page

**Depends on:** T001

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1) (it is tagged [US2] as a prerequisite move, though its consumer, "Not for me"/Undo, is User Story 6).

---

### Task 17: [US2] Create `sy/SameYearList.js`: highlights under month headings from January, each `MomentRow`, `TripRow` or `LifeEventRow` wrapped with its owner's face and name; count lines; "<name>: and N more" opening that person's `ShowAllList` with "Back to highlights", plain as on the own year page (no reason labels, no "Not for me"), a count line opening it at its month; each person's loading, failed and gap parts; tapping a row selects its first photo, changing a picked month if needed, a year-only row returning to the whole year, a row with no photos making its owner current (FR-013 to FR-016, FR-018, FR-026); prototype states `quiet-month`, `sometime`, `show-more` (T017)

**Files:**
`src/components/timeline/sameYear/SameYearList.js` (new).

**Requirements:**
- FR-013: "The list MUST show highlights under month headings, January to December, each with its owner's face and name. Which memories are highlights MUST be the same as on a person's own year page."
- FR-014: "A month, or "Sometime in <year>", in which a person has memories but no highlight MUST show their face and a count line ("Sami: 2 memories →") that opens their full list there."
- FR-015: "A memory dated only to the year MUST be under "Sometime in <year>" and in no month. Every date MUST show at its stored precision and never shift with time zone."
- FR-016: "For each person with memories beyond those shown, the list MUST offer "<name>: and N more", listing all of that person's memories of the year by month, with **Back to highlights**. That list MUST be as on a person's own year page: no reason labels and no "Not for me" there (owner, 2026-12-04)."
- FR-018: "Tapping a memory's or trip's row MUST make its first photo its owner's shown photo, keeping all of the period's photos, and changing the shown month if needed. A year-only row returns to the whole year. A row with no photos makes its owner current and says there are none."
- FR-026: "A person's row and part of the year page MUST distinguish: "Nothing saved for <period>"; "Not born yet", with no age; "Died in <year>" for a year after the year they died; still loading; and "Couldn't load · Try again". Their card on the list of years MUST say "Not born yet", "Died in <year>", loading or "Couldn't load · Try again"; where they simply have nothing saved it is an empty box with no words (owner, 2026-12-04). Anything dated in such a year MUST still show. Someone with memories but no photos or videos in the period MUST have their row say so."
- SC-001: "For every photo, map place and listed item, a reader can say whose it is without tapping." (not cited by id on this task's line; added because every listed item here is wrapped with its owner's face and name.)
- User Story 2, Scenario 5: "Given Sami has 6 memories in 2019 and 2 are not highlights, Then "Sami: and 2 more" lists all 6 by month, with **Back to highlights**."
- User Story 2, Scenario 6: "Given Sami's August memories are none of them highlights, Then August shows his face and "Sami: 2 memories →", which opens his full list at August."

**Data model:**
> ## Where a listed item sits
>
> | Item | Month |
> |---|---|
> | Memory | its own date's month; year precision: "Sometime in {year}" |
> | Life event | its date's month; year precision: "Sometime in {year}" |
> | Trip | the month it starts |
> | Count line | any group where a person has memories and no highlight item |
>
> Within a month, items are in date order; on the same date, in column order.

> `showAllFor` | the column whose full list is open ("and N more"), with a starting month

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `quiet-month`: `docs/sskit/036-same-year-phone/prototype/phone-quiet-month.png`
- `sometime`: `docs/sskit/036-same-year-phone/prototype/phone-sometime.png`
- `show-more`: `docs/sskit/036-same-year-phone/prototype/phone-v2-show-more.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T004, T014, T015

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1).

---

### Task 18: [P] [US2] Create `sy/SameYearHeader.js`: "‹ Years", the year with ‹ › over the listed years of the shown people, disabled at the ends, the year as a button for the calendar (FR-008, FR-024) (T018)

**Files:**
`src/components/timeline/sameYear/SameYearHeader.js` (new).

**Requirements:**
- FR-008: "The page MUST show **‹ Years**, the year with ‹ ›, one large photo or video with its owner's face and name, position and ‹ ›, a row for each chosen person, the shown period, **Photos | Map**, and the list beneath, which scrolls while the rest stays."
- FR-024: "‹ › beside the year, and a sideways swipe on the list, MUST go to the previous or next year in which a chosen person has something. A different year MUST open on its whole year unless a month of it was picked."
- SC-003: "From any year, another year with something in the calendar's twelve shown years is reached in at most three taps, and any month of it in at most four." (not cited by id on this task's line; added because the header's ‹ › over the list of years is one of the three mechanisms SC-003 measures.)

**Data model:**
> `year`, `month` | the open year, and a picked month or none

**Depends on:** T003

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1).

---

### Task 19: [US2] Put the year page into `sy/SameYear.js`: header, photos, then the list scrolling beneath while the rest stays; opening from the list or from one card, with the way back to everyone chosen; keep the scroll position of the list of years and of the year's list and restore it when either is drawn again (FR-029); extend `screens/__tests__/TimelineScreen.sameYear.test.js` (FR-006, FR-007, FR-008) (T019)

**Files:**
`src/components/timeline/sameYear/SameYear.js` (extended); test `src/screens/__tests__/TimelineScreen.sameYear.test.js` (extended).

**Requirements:**
- FR-006: "Tapping a year MUST open it for the chosen people. Tapping a card MUST open it showing only that person, with a way back to everyone chosen."
- FR-007: "The choice of people MUST apply to everything on the year page: rows, large photo, map, memories, "and N more", calendar counts, and which years can be moved to. In this spec "the chosen people" means these."
- FR-008: "The page MUST show **‹ Years**, the year with ‹ ›, one large photo or video with its owner's face and name, position and ‹ ›, a row for each chosen person, the shown period, **Photos | Map**, and the list beneath, which scrolls while the rest stays."
- FR-029: "While the app stays open, Generations or Same year, each side's family line, the person chosen on Generations, the chosen people, the year, month, person shown alone or "and N more", open memory and scroll position MUST survive switching tabs, opening in the Journal and going back to the list. Generations and Same year MUST each keep their own place."
- SC-005: "After opening something in the Journal and coming back, the reader is at the same place." (not cited by id on this task's line; added because this is the task that keeps the list scroll position across re-draws.)
- User Story 2, Scenario 1: "Given all three have memories in 2019, When it opens, Then the large photo is Nadia's, each person has a row with face, name, age that year, memory count and photos, and the list shows highlights under month headings, each with its owner's face."
- User Story 1, Scenario 4: "Given Nadia and Yusuf are chosen, When she opens 2019, Then only their rows, photos, map places, memories and counts show."
- User Story 1, Scenario 5: "Given all three are chosen, When she taps Sami's card for 2019, Then 2019 opens showing only him, and Show all three returns to the three."

**Contract:**
> `screens/TimelineScreen.js` | the Generations · Same year switch; the line rooted at the reader with a chosen depth; mounts Same Year; announces writes; horizontal-swipe helper moves to `timelineSwipe.js` | Generations, year page, Jump to a year

**Data model:**
> `year`, `month` | the open year, and a picked month or none

> `only` | one column shown alone, or none

> scroll offsets | the list of years and the year's list

**Depends on:** T012, T017, T018

**From tasks.md:**
> **Test on its own**: open a year; step one person's photos and the full screen; every item shows its owner.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 2 - Three lives in one year (P1).

---

### Task 20: [P] [US3] Add optional `views`, `startView`, `isOpen(period)` and `monthFooter(year)` to `components/journal/CalendarSheetBody.js`: only the listed views; an open period with no count is neither faded nor disabled, in the year drop-down list too; the footer under the month view. With none passed nothing changes: the calendar tests of all screens and their snapshot pass unchanged (FR-021, FR-022, FR-025, research R9) (T020)

**Files:**
`src/components/journal/CalendarSheetBody.js`.

**Requirements:**
- FR-021: "There MUST be no row of months. Tapping the year MUST open the Journal's calendar sheet with Month and Year views only. Its counts are the chosen people's memories together; empty periods are faded and cannot be picked; a period holding only life events can be picked and shows no count; while a chosen person is loading or has failed, a period with nothing known is not faded."
- FR-022: "The Month view MUST offer "The whole of <year>" for the year it is showing, when that year has something. Picking a month of another year MUST open that year and then that month."
- FR-025: "The Journal's own calendar MUST keep working as today."

**Contract:**
> `components/journal/CalendarSheetBody.js` | optional `views`, `startView`, `isOpen(period)`, `monthFooter(year)` | Journal, a person's journal, Family, Home

**Depends on:** T001

**From tasks.md:**
> ## Phase 6: User Story 3 - Months and years (P1)
>
> **Test on its own**: pick months and years from the calendar and headings, step and swipe, return to the whole year.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 3 - Months and years (P1). Also see `research.md` R9 ("The calendar sheet").

---

### Task 21: [US3] Add the calendar rules to `sy/sameYearModel.js` (counts summed over shown ready people from overview `momentCount` and `monthCounts`; open without count for life events only, anyone loading or failed, or a month unknown) and create `sy/SameYearCalendar.js` using the Journal's `CalendarSheet` with Month and Year views, starting on the month view of the open year, the shown people's names as the sheet's note, "The whole of <year>" when that year has something, a month of another year opening that year then month (FR-021, FR-022, FR-027); prototype states `calendar-month`, `calendar-year` (T021)

**Files:**
`src/components/timeline/sameYear/sameYearModel.js` (`sy/sameYearModel.js`, extended); `src/components/timeline/sameYear/SameYearCalendar.js` (new).

**Requirements:**
- FR-021: "There MUST be no row of months. Tapping the year MUST open the Journal's calendar sheet with Month and Year views only. Its counts are the chosen people's memories together; empty periods are faded and cannot be picked; a period holding only life events can be picked and shows no count; while a chosen person is loading or has failed, a period with nothing known is not faded."
- FR-022: "The Month view MUST offer "The whole of <year>" for the year it is showing, when that year has something. Picking a month of another year MUST open that year and then that month."
- FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of years, the year page or the calendar. "There is nothing yet" MUST be said only when every chosen person has loaded."
- SC-003: "From any year, another year with something in the calendar's twelve shown years is reached in at most three taps, and any month of it in at most four." (not cited by id on this task's line; added because the calendar is one of the three mechanisms SC-003 measures.)
- User Story 3, Scenario 1: "Given 2019, When she taps the year, Then the calendar opens with Month and Year views and no day view; months and years in which no chosen person has anything are faded and cannot be picked."

**Contract:**
> `monthCounts` (12 integers, January first) | overview year row | months of unread years are unknown, not faded

**Data model:**
> ## Calendar and arrows
>
> - A year is listed, and reached by ‹ ›, when a shown person with a ready overview has something in it.
> - Calendar counts are memories only, summed over the shown people with a ready overview.
> - A period is pickable without a count when it holds only life events, when any shown person is loading
>   or failed, or when a month is unknown (no `monthCounts` and the year not read).

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `calendar-month`: `docs/sskit/036-same-year-phone/prototype/phone-calendar-month.png`
- `calendar-year`: `docs/sskit/036-same-year-phone/prototype/phone-calendar-year.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T004, T020

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 3 - Months and years (P1). Also see `contracts/server-reads.md`'s "From `035-same-year-web`'s server change" table for `monthCounts`.

---

### Task 22: [US3] In `sy/SameYear.js` and `sy/SameYearList.js`: picking a month (calendar or heading, each heading carrying "show above", the picked one "shown above") scrolls the list to it and limits photos and rows, the list keeping the whole year; "See whole year" or the picked heading again restores; move `isClearlyHorizontalDrag` and the swipe distances from `screens/TimelineScreen.js` to `tl/timelineSwipe.js` and use them for a sideways swipe on the list to the neighbouring year (FR-023, FR-024); `screens/__tests__/TimelineScreen.moving.test.js` passes unchanged; prototype state `month` (T022)

**Files:**
`src/components/timeline/sameYear/SameYear.js`; `src/components/timeline/sameYear/SameYearList.js`; `src/screens/TimelineScreen.js` (swipe helper removed from); `src/components/timeline/timelineSwipe.js` (new, moved to); test `src/screens/__tests__/TimelineScreen.moving.test.js` (unchanged).

**Requirements:**
- FR-023: "Picking a month, from the calendar or a month heading, MUST scroll the list to it and limit the large photo, rows and map to it; the list MUST keep the whole year. **See whole year**, or tapping the picked month's heading again, MUST restore the whole year."
- FR-024: "‹ › beside the year, and a sideways swipe on the list, MUST go to the previous or next year in which a chosen person has something. A different year MUST open on its whole year unless a month of it was picked."
- SC-003: "From any year, another year with something in the calendar's twelve shown years is reached in at most three taps, and any month of it in at most four." (not cited by id on this task's line; added because the swipe-to-neighbouring-year here is one of the three mechanisms SC-003 measures.)
- User Story 3, Scenario 2: "Given the Month view, When she picks June, Then the list scrolls to June and still holds the whole year, and the photos, rows and map show only June, with "June 2019" and See whole year."
- User Story 3, Scenario 3: "Given June is shown, When she taps See whole year or the June heading again, Then the whole year is shown."
- User Story 3, Scenario 4: "Given the Month view for a year with something, When she taps The whole of 2019, Then that year shows whole."
- User Story 3, Scenario 5: "Given chosen people have something in 2015, 2018 and 2019 and nothing in 2016 or 2017, When she presses ‹ on 2018 or swipes the list that way, Then 2015 opens on the whole year."
- User Story 3, Scenario 6: "Given she is on 2019 and picks February 2015 in the calendar, Then 2015 opens showing February."

**Data model:**
> `year`, `month` | the open year, and a picked month or none

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `month`: `docs/sskit/036-same-year-phone/prototype/phone-month.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T019, T021

**From tasks.md:**
> **Test on its own**: pick months and years from the calendar and headings, step and swipe, return to the whole year.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 3 - Months and years (P1).

---

### Task 23: [US4] Add `sy/__tests__/SameYear.gaps.test.js` over the whole screen and fix what it finds in `sy/`: nothing saved; not born, with no age; died, with and without something dated; no birth year; loading; one failed beside two loaded, on cards, rows, list and calendar; "Try again" filling in while year and month stay; "nothing yet" only when all have loaded; a 404 removing that person's content; fewer than three people; nobody with a photo (FR-026, FR-027, FR-030); prototype states `not-born`, `died`, `died-dated`, `loading`, `failed`, `nothing` (T023)

**Files:**
`src/components/timeline/sameYear/__tests__/SameYear.gaps.test.js` (new), and whatever files in `src/components/timeline/sameYear/` the test finds broken.

**Requirements:**
- FR-026: "A person's row and part of the year page MUST distinguish: "Nothing saved for <period>"; "Not born yet", with no age; "Died in <year>" for a year after the year they died; still loading; and "Couldn't load · Try again". Their card on the list of years MUST say "Not born yet", "Died in <year>", loading or "Couldn't load · Try again"; where they simply have nothing saved it is an empty box with no words (owner, 2026-12-04). Anything dated in such a year MUST still show. Someone with memories but no photos or videos in the period MUST have their row say so."
- FR-027: "A failed or still-loading person MUST NOT be drawn as empty anywhere: the list of years, the year page or the calendar. "There is nothing yet" MUST be said only when every chosen person has loaded."
- FR-030: "Nothing on the page — counts, highlights, photos, map places, calendar counts, opened memories — may come from memories the viewer is not allowed to see. When what may be shown cannot be determined, nothing partial is shown for that person (FR-026)."
- SC-004: "No relative who was not born, had died, or whose information failed to load is ever shown as having done nothing." (not cited by id on this task's line; this is the task whose whole purpose is verifying SC-004.)
- User Story 4, Scenario 1: "Given Yusuf has nothing in June 2019, When June shows, Then his part says "Nothing saved for June 2019"."
- User Story 4, Scenario 2: "Given 1960, Then Nadia's and Sami's parts say "Not born yet", with no age."
- User Story 4, Scenario 3: "Given Hana died in 2019 and has nothing dated 2022, Then her parts for 2022 say "Died in 2019"."
- User Story 4, Scenario 4: "Given something of Hana's is dated 2022, Then it shows, and her row also says "Died in 2019"."
- User Story 4, Scenario 5: "Given Sami's information fails to load, Then his card, row and part of the list say "Couldn't load · Try again", the others show normally, and nothing is drawn as empty for him."
- User Story 4, Scenario 6: "Given Try again succeeds, Then his parts fill in and the chosen year and month stay."
- User Story 4, Scenario 7: "Given Yusuf has an April memory with no photos, When April shows, Then his row says so and the memory is listed."

**Data model:**
> ## Gap wording, in this order
>
> 1. overview or year failed: "Couldn't load · Try again"
> 2. still loading: loading
> 3. has something: the content ("Died in {year}" beside it when after the death year; the photo row says
>    there are no photos when there are none)
> 4. birth year known and the year before it: "Not born yet", no age
> 5. death year known and the year after it: "Died in {year}"
> 6. otherwise: "Nothing saved for {period}"

> ## Per person
>
> | Read | Status | Used for |
> |---|---|---|
> | overview | loading / ready / failed | list of years, cards, calendar, birth and death year |
> | open year, highlights | loading / ready / failed | list |
> | open year, all | loading / ready / failed | photos, map, count lines, full list |

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `not-born`: `docs/sskit/036-same-year-phone/prototype/phone-not-born.png`
- `died`: `docs/sskit/036-same-year-phone/prototype/phone-died.png`
- `died-dated`: `docs/sskit/036-same-year-phone/prototype/phone-died-dated.png`
- `loading`: `docs/sskit/036-same-year-phone/prototype/phone-loading.png`
- `failed`: `docs/sskit/036-same-year-phone/prototype/phone-failed.png`
- `nothing`: `docs/sskit/036-same-year-phone/prototype/phone-v2-nothing.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T022

**From tasks.md:**
> ## Phase 7: User Story 4 - Gaps that tell the truth (P1)
>
> **Test on its own**: a year before a birth, after a death with and without something dated, and one person failing.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 4 - Gaps that tell the truth (P1).

---

### Task 24: [P] [US4] Add a test to `tl/__tests__/PeopleRail.test.js` stating that a person with a death year shows both years under their face on Generations (spec Assumptions, research R12); change no behaviour (T024)

**Files:**
`src/components/timeline/__tests__/PeopleRail.test.js` (test added only; no behaviour change).

**Requirements:**
- Assumptions (spec.md, not a numbered FR/SC): "Generations, a relative who has died: once the death year arrives, the caption under their face shows "1940 – 2019" where it showed "1940 – present". The owner chose this (2026-12-04)."
- Related in spirit to User Story 4, Scenario 3: "Given Hana died in 2019 and has nothing dated 2022, Then her parts for 2022 say "Died in 2019"." (that scenario is about year-page wording; this task is the equivalent fact shown as the caption under a face on Generations.)

**From tasks.md:**
> **Test on its own**: a year before a birth, after a death with and without something dated, and one person failing.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 4 - Gaps that tell the truth (P1). Also see `research.md` R12 ("The death year") — note R12 corrects an error in `035`'s own research, which claimed the phone reads none of this.

---

### Task 25: [US6] In `sy/SameYearList.js`: open one memory in place (the large photo shrinks), with `MemoryPanel`; own controls follow who is reading; each person's rows get their `personId` and whether the timeline is the reader's own; "Open in Journal" navigates as `screens/TimelineScreen.js` does and returns to the same place; hidden trips and "Show in highlights" in the reader's full list (FR-019, FR-020, FR-029); prototype states `memory`, `relative-actions` (T025)

**Files:**
`src/components/timeline/sameYear/SameYearList.js` (extended).

**Requirements:**
- FR-019: "A memory MUST open in place under its row, one at a time, with date, place, text and voice recording, while the large photo shrinks. A memory that is gone and one that failed to load MUST be told apart."
- FR-020: "Trip and life-event rows, star, Hide, hidden items and showing them again, "Not for me" with Undo, and "Open in Journal" MUST behave as on a person's own year page (`033` FR-012 to FR-014, FR-016, FR-018 and FR-021), applied to each person's rows according to who is reading. A "Not for me" or its Undo MUST apply to every row on the page showing the same pick, and change nobody else's view."
- FR-029: "While the app stays open, Generations or Same year, each side's family line, the person chosen on Generations, the chosen people, the year, month, person shown alone or "and N more", open memory and scroll position MUST survive switching tabs, opening in the Journal and going back to the list. Generations and Same year MUST each keep their own place."
- SC-005: "After opening something in the Journal and coming back, the reader is at the same place." (not cited by id on this task's line; added because "Open in Journal... returns to the same place" is literally what this task implements.)
- User Story 6, Scenario 1: "Given a memory row, When its arrow is tapped, Then it opens under the row with date, place, text and voice recording, and the large photo shrinks; opening another closes it."
- User Story 6, Scenario 2: "Given her own memory, Then it carries star, Hide and, when opened, Open in Journal; a relative's carries none of these."
- User Story 6, Scenario 5: "Given she opens a memory in the Journal and comes back, or switches tabs, Then the same people, year, month and open memory are there."

**Data model:**
> `openEntryId` | the one open memory

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `memory`: `docs/sskit/036-same-year-phone/prototype/phone-memory.png`
- `relative-actions`: `docs/sskit/036-same-year-phone/prototype/phone-relative-actions.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T017, T019, T022

**From tasks.md:**
> ## Phase 8: User Story 6 - Reading and curating (P2)
>
> **Test on its own**: open a memory of two people, star, hide, "Not for me" and Undo, show one person, leave and return.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 6 - Reading and curating (P2).

---

### Task 26: [US6] Writes in Same Year: refetch and announce after a star, hide or trip hide; keep dismissed picks for the page and draw `DismissedPlaceholder` for every row with that dismiss key, restored by its Undo; a failure says "Couldn't save. Try again" and leaves the row as it was; test both directions between Generations and Same Year (FR-020, FR-028, research R7); prototype state `save-error` (T026)

**Files:**
Not named explicitly in the task line. Implied by the work described: `src/components/timeline/sameYear/useSameYearData.js` and/or `src/components/timeline/sameYear/useSameYearPlace.js` (refetch/announce, dismissed picks), `src/components/timeline/sameYear/SameYearList.js` (drawing `DismissedPlaceholder` and the save-error message), plus a test exercising `src/components/timeline/timelineChanges.js` in both directions (Generations to Same Year and back).

**Requirements:**
- FR-020: "Trip and life-event rows, star, Hide, hidden items and showing them again, "Not for me" with Undo, and "Open in Journal" MUST behave as on a person's own year page (`033` FR-012 to FR-014, FR-016, FR-018 and FR-021), applied to each person's rows according to who is reading. A "Not for me" or its Undo MUST apply to every row on the page showing the same pick, and change nobody else's view."
- FR-028: "A star, Hide, "Not for me" or Undo that fails MUST say so and leave the row as it was."
- User Story 6, Scenario 3: "Given a relative's guessed trip or gathering, Then it carries Not for me with Undo."
- User Story 6, Scenario 6: "Given a star that fails to save, Then it is put back and the screen says so."

**Contract:**
> Writes | marks, trip hides, candidate dismiss and restore | as `033`

**Data model:**
> `dismissed` | picks dismissed on this page, by dismiss key

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `save-error`: `docs/sskit/036-same-year-phone/prototype/phone-save-error.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T005, T016, T025

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 6 - Reading and curating (P2). Also see `research.md` R7 ("'Not for me' and other writes").

---

### Task 27: [US6] Show one person from the face beside a listed memory: "Show all three" or the form for two chosen, other photo rows dimmed, list and photos limited to that person, and back (FR-017); prototype state `one-person` (T027)

**Files:**
Not named explicitly in the task line. Implied: `src/components/timeline/sameYear/SameYearList.js` (the face tap), `src/components/timeline/sameYear/SameYearPhotos.js` (dimming other rows, limiting photos/map), `src/components/timeline/sameYear/useSameYearPlace.js` (the `only` state).

**Requirements:**
- FR-017: "Tapping the face beside a listed memory MUST show only that person, with **Show all three**, or the equivalent for two chosen; the other rows MUST be dimmed and the map limited to that person."
- User Story 6, Scenario 4: "Given a face beside a listed memory, When tapped, Then only that person is shown, the other chosen rows are dimmed, and Show all three (or all selected) returns."

**Data model:**
> `only` | one column shown alone, or none

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `one-person`: `docs/sskit/036-same-year-phone/prototype/phone-one-person.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T025

**From tasks.md:**
> **Test on its own**: open a memory of two people, star, hide, "Not for me" and Undo, show one person, leave and return.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 6 - Reading and curating (P2).

---

### Task 28: [US5] Add the map rules to `sy/sameYearModel.js`: places of the shown people's photos in the shown period, one entry per person per place with a sideways offset where places coincide, rough places as areas, none without a location (FR-012) (T028)

**Files:**
`src/components/timeline/sameYear/sameYearModel.js` (`sy/sameYearModel.js`, extended).

**Requirements:**
- FR-012: "Map MUST take the large photo's place and show one map of the chosen people's places for the shown period. It MUST say whose each place is, keep every person visible where places coincide, show a roughly known place as an area, and show no hidden place. Tapping a face MUST make that person's photo from there the shown one. With no places there MUST be no map to choose."
- User Story 5, Scenario 3: "Given a place the viewer may only see roughly, Then it is an area, saying whose it is."
- User Story 5, Scenario 4: "Given no place for the shown period, Then there is no map to choose."

**Contract:**
> Open year, each person | `GET /lifeline/{personId or me}/year/{year}?view=highlights` and `view=all` | as `033`

**Depends on:** T021

**From tasks.md:**
> ## Phase 9: User Story 5 - The shared map (P2)
>
> **Test on its own**: a year where two people share a place and one has a rough place.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 5 - The shared map (P2).

---

### Task 29: [US5] Create `sy/SameYearMap.js` and `sy/SameYearMap.web.js` (as `tl/YearMap.web.js`): faces as markers that can be tapped, with the place name under them, selecting that person's photo from there; the shown photo's place marked; a rough place as a circle labelled as an area with whose it is; the map can be moved and zoomed; faces drawn once their pictures have loaded; add **Photos | Map** to `sy/SameYearPhotos.js`, Map taking the large photo's place and absent when there are no places; limited to one person when only one is shown (FR-012, FR-017, research R10); prototype state `map` (T029)

**Files:**
`src/components/timeline/sameYear/SameYearMap.js` (new); `src/components/timeline/sameYear/SameYearMap.web.js` (new); `src/components/timeline/sameYear/SameYearPhotos.js` (extended, adds Photos | Map toggle).

**Requirements:**
- FR-012: "Map MUST take the large photo's place and show one map of the chosen people's places for the shown period. It MUST say whose each place is, keep every person visible where places coincide, show a roughly known place as an area, and show no hidden place. Tapping a face MUST make that person's photo from there the shown one. With no places there MUST be no map to choose."
- FR-017: "Tapping the face beside a listed memory MUST show only that person, with **Show all three**, or the equivalent for two chosen; the other rows MUST be dimmed and the map limited to that person."
- SC-001: "For every photo, map place and listed item, a reader can say whose it is without tapping." (not cited by id on this task's line; added because the map markers are exactly the "say whose each place is" case SC-001 covers.)
- User Story 5, Scenario 1: "Given two people have photos at one place, When the map shows, Then both faces are visible there."
- User Story 5, Scenario 2: "Given Sami's face at a place, When tapped, Then Sami's photo from there becomes the shown photo and that place is marked."
- User Story 5, Scenario 3: "Given a place the viewer may only see roughly, Then it is an area, saying whose it is."
- User Story 5, Scenario 4: "Given no place for the shown period, Then there is no map to choose."

**Data model:**
> `tab` | `photos` or `map`

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md`.
- `map`: `docs/sskit/036-same-year-phone/prototype/phone-map.png`

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T014, T027, T028

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. This task belongs to User Story 5 - The shared map (P2). Also see `research.md` R10 ("The map").

---

### Task 30: Compare every prototype state (version 2 where `prototype.md` names it) with the screen on a short and a tall window size and correct content or arrangement differences in `sy/`; keep two memory rows readable under the photos on a 390 by 844 window (SC-006); run `npm test`, record the counts beside the T001 baseline and confirm every earlier test passes unchanged apart from those updated by T008, T009 and T010 (SC-007, SC-008, FR-025, FR-031) (T030)

**Files:**
Across `src/components/timeline/sameYear/`: no specific files named in the task line; whichever files need content or arrangement correction after comparing with the prototype. Also re-runs `npm test` project-wide.

**Requirements:**
- FR-025: "The Journal's own calendar MUST keep working as today."
- FR-031: "A person's own year page and its "Jump to a year" MUST keep working as today, apart from FR-032 and FR-035. Generations changes only as FR-001, FR-002, FR-033 to FR-035 and the caption under a relative who has died (Assumptions) say; which years it lists, its loading, failure and empty states and what tapping a year opens MUST stay."
- SC-006: "On the owner's iPhone, at least two listed memories are readable below the photos without scrolling the page itself."
- SC-007: "A person's year page and the Journal's calendar behave as before, apart from FR-032 and FR-035."
- SC-008: "No tap on a face ever removes another face from the row."

**Prototype:**
See `C:/Aqrava/docs/sskit/036-same-year-phone/prototype/prototype.md` — this task's job is to compare every one of its 27 states (using the version 2 images where `prototype.md` marks a state as version 2: `years`, `years-two`, `years-one`, `generations`, `generations-father`, `years-gaps`, `nothing`, `show-more`) against the built screens, on both a short and a tall iPhone window.

> "The approved prototype (`docs/sskit/036-same-year-phone/prototype/` in the planning repository) settles content, arrangement and taps, never styling; compare each screen with its state's picture."

**Depends on:** T023, T024, T026, T029

**From tasks.md:**
> ## Phase 10: Polish

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Polish task — no story (applies to all stories).

---

### Task 31: Owner checks on a preview build on their iPhone, from the planning repository's `specs/036-same-year-phone/quickstart.md` (not done by the builder; record as waiting for the owner) (T031)

**Files:**
None in the mobile-app repository — this task is performed by the owner on a preview build, following `specs/036-same-year-phone/quickstart.md` in the planning repository.

**Requirements:**
None — verification.

**Depends on:** T030

**From tasks.md:**
None.

**Context:**
See `C:/Aqrava/specs/036-same-year-phone/spec.md` and `C:/Aqrava/specs/036-same-year-phone/plan.md` for full requirements and architecture. Polish/verification task — no story. **This task is NOT built by the implementer loop.** It is a manual, owner-performed check on a real iPhone preview build (map, swipes, video, room on screen — things `research.md` R13 and the plan's Testing line say can only be proved on a device), run against `C:/Aqrava/specs/036-same-year-phone/quickstart.md`'s 16-step table. It should be parked as waiting-for-owner, not dispatched to a build subagent.
