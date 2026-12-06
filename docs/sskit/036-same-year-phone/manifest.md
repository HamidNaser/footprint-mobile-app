# SSKit run manifest: 036-same-year-phone

## sskit-build — 2026-12-05T23:49:47Z

🟢 Confirmed — all 31 build tasks accounted for (30 built, 1 parked for the owner)

**What this means for the product:** Same year on the iPhone is built. The Timeline tab now carries a
**Generations · Same year** switch; Same year shows any one, two or three of a reader, a parent and a
grandparent side by side for one year — choosing who, a list of years, an open year (a large photo, a
row per person, highlights by month, months and years from the calendar, a shared map), reading and
curating (star, Hide, Not for me with Undo, opening a memory), and gaps that always say what they mean
rather than ever showing a relative as having done nothing. A real pre-existing bug on Generations (a
tapped face made younger relatives vanish from the row) is fixed at its root. Nothing is live for a
reader yet — that happens once this pull request merges.

**Questions for you:** none — no decision in the build needed the owner; every judgement call made
along the way is recorded in the Notes below and in the ledger it draws from.

**Decided for you:** every one of 30 tasks (T001–T030) went through an implementer/reviewer cycle, with
a further fix round wherever the reviewer found something, each fix re-reviewed before the task counted
as done. T031 — the owner's own check on a preview build, from this feature's `quickstart.md` — is not
done by the builder, per its own line in `tasks.md`; this computer cannot start that build, and the
check itself needs a real iPhone.

**Basic explanation:** this was a 30-task build, each task done by one agent and checked by a second,
independent one, with disagreements worked through before a task counted as finished. Several real
defects were found this way and fixed before they could reach a reader — a bug that would have let a
chosen person's photo keep showing after they were switched off, a case where a dismissed memory could
leave a stray "Not for me" on the list, and the one that started this whole feature: tapping a relative
on Generations making younger relatives disappear from the row. The last task went back through every
one of the 27 approved pictures of the screens and fixed what still differed.

- Gate decision: N/A (a build stage, not a gate)
- Artifact: branch `036-same-year-phone` in `footprint-mobile-app`, commits `742c8d7`..`9f3124b` (30
  tasks); full ledger at `.superpowers/sdd/build-plan-036-same-year-phone/progress.md` (git-ignored,
  kept on this computer only)
- Notes: baseline measured at T001 was 181 suites / 3237 tests; final count after T030 was 202 suites /
  4147 tests, all passing, with only the three corrections T008/T009/T010 were explicitly authorised to
  make to Generations' own pre-existing tests (fixing the restarting-row bug). Judgement calls made
  along the way and already recorded in the ledger include: `shownColumns` (collapsed) versus
  `chosenColumns` (uncollapsed) for which surfaces dim rather than remove a face; `monthCounts` absent
  because sibling feature `035-same-year-web`'s server change has not shipped read as "unknown", never
  as "empty"; the save-error wording kept as Generations' own ("Couldn't save. Try again") rather than
  the prototype's draft line, since FR-020/FR-031 bind Same year's behaviour to a person's own year
  page; `tab` (Photos/Map) held as the open year page's own state rather than page-wide state, matching
  an existing Generations precedent. T031 is parked, not failed — it is this feature's own designed
  final step, done by the owner once the code ships.

## sskit-review — 2026-12-05T23:49:47Z

🟢 Confirmed — whole-branch review clean after one fix round

**What this means for the product:** an independent, final look at the entire branch together — not
just task by task — found no critical problems and one real bug reachable by an ordinary reader: after
stepping to a different year or month, the very first tap on the arrow beside the big photo did nothing
(it took a second tap to see the photo move). That is fixed, along with two small, low-risk clean-ups
(the map saying "You" about the reader, consistent with the rest of the feature, and some unused leftover
code). Four smaller differences from the approved pictures were found and are listed below for your
decision rather than fixed outright, since each is a judgement call about what the pictures mean, not a
plain mistake.

**Questions for you:** (👤 product owner, not yet asked — carried forward for whenever you next look at
this feature, not blocking the merge)
- The reader's own badge on the large photo says "You"; six approved pictures show "You · Nadia". Keep
  "You" alone (current, matching the one picture that shows a fallback with no photo), or add the name
  back? Recommendation: add the name back — the six pictures outnumber the one ambiguous case.
- A month holding both a highlighted memory and a count line ("Sami: 2 memories →") currently lists the
  count line after all highlights; the approved `quiet-month` picture interleaves them in the order the
  people are shown. Change the order, or accept the difference? Recommendation: change it — the
  approved picture is specific here and the current reasoning for the code doesn't hold up against it.
- "and N more" (a person's full list of the year) shows no face, name or place on each row; the
  approved picture shows all three. The list's own heading already says whose list it is. Add them, or
  leave the heading as sufficient? Recommendation: add them — the fix is small and the components
  already support it.
- "Died in {year}" sits after the photo thumbnails on a row that has them; the approved picture puts it
  right after the name, before the thumbnails. Move it, or leave it? Recommendation: move it — this is
  a plain arrangement difference with no competing reason to keep it as built.

**Decided for you:** the map's rough-place area showing the person's face (rather than an empty circle,
as one picture shows) was already settled in the build, for a good reason (it says whose place it is
without a second tap) — this review re-confirmed that and didn't reopen it. The save-error wording was
also re-confirmed, not reopened.

**Basic explanation:** one reviewer went through the whole branch at once — every requirement, the
complete test suite (run fresh, not trusted from the build), and a comparison against the approved
pictures that the build's own last task had already done once. Running the app with real family data
to literally screenshot each picture wasn't possible without creating a test setup this feature doesn't
have, so the comparison was done by reading the built code against each picture directly, the same way
most of the pictures were already checked during the build. That caught one real, reachable bug the
per-task reviews had missed, because it only showed up where three separately-correct pieces met — and
it's now fixed and proven with a test that checks what's actually drawn on screen, not just an internal
value.

- Gate decision: Clean after one fix round
- Artifact: review findings in this session; fix commit `f086b3c`
- Notes: **Document drift** — `data-model.md`'s `tab` row says it is page-wide state; the code holds it
  as the open year page's own state (matches an existing Generations precedent, not a regression).
  `data-model.md`'s "Shown people" section describes one reading of `chosen`; the code correctly needs
  two (`shownColumns` collapsed for the list/large photo/map/calendar, `chosenColumns` uncollapsed for
  the photo rows only, since FR-017 requires those to be dimmed rather than removed). `data-model.md`'s
  calendar section's "month unknown" wording is narrower in the code than on paper (a year with a known
  zero count is treated as known-empty, not unknown, which cannot hide content). `data-model.md`'s gap
  wording section doesn't say that "no photos" wording is decided alongside the "Died in" note in the
  same place. `data-model.md`'s "item sits" ordering rule doesn't yet say where a count line sits
  relative to a highlight in the same group (see the question above). `plan.md`/`contracts/ui-components.md`
  don't list `tl/timelineStyles.js` (new, shared) or the optional `ownerName`/`placeName` props T030 added
  to `MomentRow`/`TripRow`/`LifeEventRow` (additive, Generations unaffected). **Prototype comparison:**
  spec.md's Prototype block names 27 states; none could be screenshotted (every one needs sign-in and
  this feature's own family data, which this repo has no fixture or mock harness to provide, and reaching
  them against a deployed account is against the rules for this check) — all 27 were checked by reading
  the code against their approved picture instead, a sample re-verified independently of the build's own
  T030 pass. **Prototype drift:** the map's rough-place circle showing the person's face rather than
  being empty (settled at build time, re-confirmed, serves "say whose it is" better); the save-error
  banner being a full-width replacement in the picture versus the row staying in place with its own
  message in the build (the row must stay, per FR-028, and the wording is bound to Generations' own by
  FR-020/FR-031); the "nothing yet" state's heading and exact wording (matches the app's existing
  Generations screen and the spec's own quoted wording, both of which win over the picture); the
  standing "at least one stays selected" note shown whenever one person is chosen, rather than only at
  the moment a tap is refused (the picture doesn't show the note at all; FR-003 requires it, and showing
  it early explains the refusal before it happens); draft wording differences throughout (ages, "1 of
  24" vs "1/24"), which the prototype never binds. **Checked by reading the code:** all 27 states.

## sskit-verify — 2026-12-05T23:57:03Z

🟢 Confirmed — the project's own tooling run fresh, all passing

**What this means for the product:** before this feature could be called finished, its own tests were
run one more time, fresh, rather than trusted from the build or the review. All 203 suites and 4156
tests passed, including every one of Generations' own existing tests and the Journal's calendar
tests — the two places most at risk of a hidden regression, since this feature extends shared code
both of them already depend on.

**Questions for you:** none at this stage — the one open question from bringing the documents up to
date (below) already covers everything undecided.

**Decided for you:** nothing new; this stage only runs and records evidence.

**Basic explanation:** this app has one test command (`npm test`) and no separate build or lint step
worth running (this repository's lint is a documented no-op). It was run fresh, in full, and every
test passed.

- Gate decision: Passed
- Artifact: `npx jest` output, run fresh in this session — 203 suites / 4156 tests / 2 snapshots, all
  passing, 0 failures
- Notes: no lint or type-check script exists in `package.json` beyond `test`; this repo's own
  documentation records lint as a no-op (eslint not installed). No build step applies to an Expo app
  outside its own dev/preview tooling, which is reserved to the owner.

## sskit-docsync — 2026-12-05T23:57:03Z

🟡 Update — documents brought up to date; five items carried to the owner in one question

**What this means for the product:** the feature's written record (`spec.md`, `plan.md`,
`data-model.md`, `contracts/`) now says what was actually built, for the five small details the build
decided along the way that the documents hadn't caught up to. Five further small differences from the
approved pictures are listed for you in one email/GitHub question (036-Q1) rather than changed
outright, since a real difference from the approved prototype is always your call.

**Questions for you:** asked as 036-Q1 (see the pull request body and the question itself for the
full text) — one item already agreed by the review and only needing your yes to apply the document
change, four undecided prototype differences (the large photo's "You" badge, a count line's position
in a quiet month, the full list's missing face/name/place, "Died in {year}"'s position on a row with
photos). My recommendation on all five: take every recommendation as listed.

**Decided for you:** five documentation details, each one a place the documents were silent, vague, or
narrower/wider than the code without a requirement being at stake — listed in `spec.md`'s own *Changes
during build* section with the reason for each.

**Basic explanation:** a build makes small decisions the planning documents never saw. This step reads
every one of those decisions back out of the build's own record and the final review, and either
writes it into the documents directly (when it is a detail nobody would need to approve) or asks about
it (when it is a real difference from what was approved). Five were details and are already applied;
five more are genuine differences from the approved pictures and are one question, still open.

- Gate decision: N/A — one question open (036-Q1), everything else applied
- Artifact: `spec.md` (new *Changes during build* section), `data-model.md`, `plan.md`,
  `contracts/ui-components.md`, `tasks.md` (T001–T030 ticked); `docs/sskit/036-same-year-phone/build-plan.md`
  and `build-ledger.md` copied from the build's own working files
- Notes: mode unattended (runner session). 10 differences found: 5 details (updated directly, no
  approval needed), 0 defects, 1 accepted change (the review already agreed it; asked anyway per the
  documents-change rule), 4 open changes (prototype differences, not yet decided) — all 5 non-detail
  items batched into one blocked question, 036-Q1, sent and carried into the pull request body under
  *Waiting for a decision on the documents*, per unattended mode. `tasks.md` re-checked against
  `speckit-analyze`'s own method after `plan.md` changed outside its ticked-boxes exemption: no new
  contradiction, no requirement lost coverage, no constitution conflict — the changes are additive
  documentation of already-reviewed, already-tested code, not new design decisions.

## sskit-analyze — 2026-12-05T23:57:03Z

🟢 Confirmed — re-checked after the documents were brought up to date

**What this means for the product:** nothing changed about what will be built; this just confirms the
updated documents still agree with each other and with the approved design, after `sskit-docsync`'s
own edits.

**Basic explanation:** `plan.md` changed outside the bounds that skip this check (adding one file to
a list), so the three core documents were re-read against each other. All 35 requirements still have a
build step, no new contradiction or duplication was introduced by the five detail edits, and no
project principle is broken.

- Gate decision: Passed
- Artifact: `specs/036-same-year-phone` (spec.md, plan.md, tasks.md), re-checked after `sskit-docsync`
- Notes: the five edits are additive clarifications of already-built, already-reviewed behaviour, not
  new decisions — none of them touch a requirement's text, a task's coverage, or the constitution.

## sskit-verify, CI fix — 2026-12-05T23:57:03Z

🟡 Update — a real CI-only failure found and fixed before the merge gate

**What this means for the product:** nothing about the feature's behaviour changed. The pull request's
own CI run failed three tests that all passed locally, which traced to a genuine, pre-existing flaw in
how this project's test suite pins its testing timezone — a test file writing to `process.env.TZ`
never reaches Jest's real environment, so the "test under a negative UTC offset" guarantee several
files relied on was silently untested on any machine, like this feature's CI runner, whose own zone is
not already negative. The fix moved the pin to the one place that genuinely works (Jest's own
configuration, read before any worker starts) and removed every other copy of the broken pattern found
in the repository, strengthening the underlying safety guarantee rather than working around the symptom.

**Questions for you:** none — this was a pre-existing test-infrastructure gap unrelated to Same year
itself, found and closed by this feature's own verification; no product decision was needed.

**Decided for you:** fixed at the cause (how `TZ` reaches the test runner), not by weakening or
removing the three failing assertions; every other file with the same broken pattern was corrected too,
not just the three that happened to fail on this particular CI run.

**Basic explanation:** this project's own rule is "a civil date is a day, not an instant" — several
test files try to prove their code never shifts a date by time zone, by running part of the suite in a
simulated negative-offset zone. The mechanism they used to request that zone from inside a test file
silently did nothing; it only ever looked like it worked on a development machine whose own real time
zone happened to already be negative. On the CI machine, whose own time zone is UTC, the same broken
mechanism produced a real, visible failure. The fix sets the zone the one place that can actually
reach the test runner before it starts, and checks that the zone really took effect — so a future
removal of that one working line stops the whole suite with a clear message, rather than silently
letting the tests drift back to testing nothing.

- Gate decision: Passed — CI green on the real pull request run (run `47588917277`, "Lint & Test",
  success) after the fix, re-verified against the merge commit (211 suites / 4284 tests, matching CI's
  own count exactly)
- Artifact: `jest.config.js` (new), `jest.setup.js` (extended), plus corrections to every test file
  found using the same broken pattern (`sameYearModel.test.js`, `sameYearModel.openYear.test.js`,
  `sameYearModel.map.test.js`, `sameYearModel.calendar.test.js`, `timelineModel.test.js`,
  `FamilySummaryScreen.calendar.test.js`, `LocationService.exifDate.test.js`, `memoryPieces.test.js`)
- Notes: this is pre-existing test infrastructure the feature's own new tests exposed, not a defect in
  `sy/` or any Same year behaviour; `sameYearModel.js` itself was independently re-confirmed, again, to
  construct no `Date` anywhere. Two review rounds: the first found the root cause and the general fix
  correct but flagged the zone-check guard as silently disabling itself exactly when `TZ` is unset
  (fixed: it now throws) and flagged that local verification covered 203 of CI's 211 suites because the
  branch was behind `release/1.0` by an unrelated feature's files (fixed: merged `release/1.0` in, ran
  211/4284 clean, confirmed the previously-unverified 8 suites pass).

## sskit-build, an answer after the story was done — 2026-12-06T01:35:53Z

🟢 Confirmed — question 036-Q1 answered (option A); the four open prototype differences built, reviewed and tested

**What this means for the product:** the owner approved every one of doc-sync's five recommendations for
Same year on the phone. The large photo's own badge now says "You · Nadia" where there is a photo to
show (not bare "You"); a quiet month's count line now sits in its own column's place among the month's
highlights, rather than always last; a relative's full list ("and N more") now shows the owner's face,
name and place on every row, the same as the month-grouped list already did; and "Died in <year>" now
sits right after a person's name on every row, not after their photos when they have some. Nothing else
about the feature changes.

**Basic explanation:** this session read the owner's reply to 036-Q1 (`APPROVE 036-Q1.1 A`), found each
of the four changes' exact code location, built each one, wrote a test that would have failed before the
fix and passes after it, and ran the whole timeline suite. A review round (see the `sskit-review` entry
below) found two of the four fixes had a real problem, both corrected before this entry.

- Gate decision: N/A (an approved-answer follow-up, not a gated stage)
- Artifact: `src/components/timeline/sameYear/SameYearPhotos.js`, `sameYearModel.js`,
  `src/components/timeline/ShowAllList.js`, `src/components/timeline/sameYear/SameYearList.js`, and
  their test files; `specs/036-same-year-phone/data-model.md`, `spec.md` (two further *Changes during
  build* lines, one per open item resolved by code rather than by documentation alone)
- Notes: commits `2013b33` (the four fixes as first built) and `564f70d` (the review's fix round,
  below). 1150 timeline tests passing, 4291 across the whole app.

## sskit-review — 2026-12-06T01:35:53Z

🟡 Update — two fix rounds; clean after the second

**What this means for the product:** before this pair of pull requests is merged, every one of the four
code changes above was checked against the approved pictures and the rest of the app by an independent
review pass, on its own model from the one that built it. Two problems it found would have been visible
to someone using the app; both are fixed.

**Basic explanation:** the review found the full list's new face/name/place was gated on the wrong flag
(`isOwnTimeline`), which would have made an ordinary relative's year page elsewhere in the app -- nothing
to do with Same year -- start repeating the owner's name on every row too. It also found the count-line
ordering fix could, for data the approved pictures never showed, put a later memory above an earlier one
in the same month. Both were corrected (a new, additive prop instead of the reused flag; a two-pass
construction instead of one comparator that could disagree with itself) and the whole suite re-run clean.
The documents were also corrected a second time, for the count-line ordering rule the first pass of this
answer missed.

- Gate decision: Clean after 1 fix round
- Artifact: review findings (first pass: 2 Critical, 2 Important, 3 Minor; second pass, verifying the
  fixes: all four confirmed resolved, no new issue) -- kept in this session's own record, not copied
  verbatim here
- Notes: **Document drift:** none left open -- `data-model.md`'s ordering sentence and `spec.md`'s
  *Changes during build* section were both corrected in the fix round, for the count-line rule the
  first pass under-described. No prototype drift: every fix was checked directly against the named PNGs
  (`phone-year.png`, `phone-year-two.png`, `phone-died-dated.png`, `phone-month.png`,
  `phone-calendar-month.png`, `phone-calendar-year.png`, `phone-no-photos.png`, `phone-quiet-month.png`,
  `phone-show-more.png`) and matches each. Two Minor findings (a stale `@param` doc comment, a missing
  test for the one-line `showOwner` hand-off between `SameYearList.js` and `ShowAllList.js`) were also
  fixed rather than parked, since both were one line each. Remaining Minor findings, parked by the
  reviewer's own call as genuinely minor: the "Died in <year>" reorder also moved it before the
  no-photos note on a row with memories but no photos, a combination no approved picture shows either
  way (commented in place); the large photo's `accessibilityLabel` still names the reader "You" alone
  where the visible badge now says "You · Nadia" (the hint names the action, the badge the photo's
  owner -- defensible, not changed).
