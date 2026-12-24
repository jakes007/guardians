# Guardians Design Direction

**Status:** active design contract for the intro, public landing page, and sign-in/sign-up UI preview. The scorer design is locked as the current prototype baseline, with refinements still open.

## Scorer design baseline

- [Interactive scorer reference](mockups/scorer-interactive.html) runs as a standalone prototype with sample data.
- Keep both remaining scores and the current turn visible. Mirror the player cards around the leg count. Place the turn indicator on the inner edge, aligned with the average, with the arrow mirrored between players. Use white for the active player's average and Sunset Orange for the other player's average.
- On checkout, light the current leg winner in Electric Blue with a white inner-edge Leg winner indicator. A non-drawn match winner gets a warm orange-lit card, a Winner indicator and a subdued opponent card. Center the scorer result confirmation in the viewport with the standard blurred modal backdrop. On the Watch Live board overview, highlight leg and match winners with an Electric Blue outline and tinted blue fill, with generous horizontal padding and compact vertical padding. On the scorer and detailed Watch Live scoreboard, use white winner text and trophy at the inner edge, without a surrounding pill, matching the To throw text. Add a subtle dark text shadow on the lit player cards to keep the white names, scores, averages and indicators readable on blue. Use the same unboxed white winner label and shadow on the Scores Only display. Give the active or winning remaining-score card a subtle 200ms scale lift (2%, 1.2% on Scores Only) without moving neighboring layout or covering the centered leg count. Respect reduced motion with the static color and label only. Clear the winner state on undo or when the next leg starts.
- On touch-only phone/tablet layouts, keep the on-screen keypad. At desktop widths with any fine pointer (including hybrid input), or wide pointer-none desktop windows, use keyboard-first entry: hide numeric keypad, expand both score cards and visit history to the full available width, keep Undo/Bust/Edit and a compact Enter action. Nine darts practice follows the same layout rule; by default on desktop, the knight stands on the left of the hero and the target, remaining score and checkout route are right-aligned. Touch layouts default to the opposite side. A swap-arrows control in the hero lets a player mirror the whole composition on any device; retain the chosen score side in local browser storage only, without altering visits, targets, shared room state or Firestore. The entire Target and Attempt row is one generous 44px tap target, including its surrounding padding; Link boards uses a rounded warm hover, padded sides, and an unchanged orange label. The target control opens a local, fixed-footprint ladder selector (171 through 512, increments of 11). Retain recorded visits when choosing a different target; linked rooms retain the server-controlled common target. Creating a room defaults to the host’s current rung, with a separate start-from-171 option when different. Joined boards inherit the room target; new room codes are four digits, collision-safe, and rate-limited.
- Show what each player scored and had left on each visit. Highlight 100+ scores and distinguish 180s with Sunset Orange at the same size as other visit scores, without a ring. Support corrections, undo, busts, checkout suggestions, and the dart-count prompt for a finish.

## Product identity

Guardians is the club's own place to organize local 01 darts nights, run live matches across three boards, and keep event and season records together. The design should feel made for the rhythms of club play: fixtures, turns, legs, groups, boards, and standings.

Use the club's requested workflows to shape the product, while keeping the visual identity and screen layouts original. Do not copy another service's branding, artwork, or complete screen composition.

**Audience:** the club organiser, players and members, people scoring at a shared tablet, and anyone the club chooses to let view published results.

**Primary experience:** setup is clear enough to run before a club night; scoring is fast and readable beside the oche; results and rankings make sense without explaining the system.

## Working visual thesis

**Precise club-night control room:** a midnight foundation, electric-blue signals for structure and live state, a small amount of orange for decisive actions, and the geometry of a dartboard used with restraint.

The direction should feel **premium, precise, and energetic**. One memorable visual moment can carry the personality; the match tables and scoring controls should stay quiet enough to use quickly.

## Brand colours

Keep the three brand values exact. The 60/30/10 balance describes the overall visual emphasis, not a per-screen quota.

| Share | Brand colour | Exact value | Main role |
| --- | --- | --- | --- |
| 60% | Midnight Black | `#090A10` | Main background and deepest surfaces. |
| 30% | Electric Blue | `#2F6BFF` | Selected navigation, active fixtures, highlights, and purposeful blue glows. |
| 10% | Sunset Orange | `#FF7A1A` | Primary actions and a few high-priority accents. |

Use off-white for most primary text. A starting neutral set is `#F3F2ED` for primary text, `#A9AEBD` for secondary text, `#141720` for raised dark surfaces, and `#2A2E3A` for separators. These are supporting neutrals, not additional brand colours, and can be tuned after contrast review.

Use blue and orange together with labels, shape, or position so colour is never the only way to understand a state. Avoid using Electric Blue alone for small body copy. Glass and shadows may use transparency, but the base brand colour tokens remain unchanged. Do not use gradients unless the user specifically asks for them.

## Type and information hierarchy

- App-wide type hierarchy: Anton Regular (400) only for actual page, hero, event, round, section, modal and board-card display headings, including digits that are part of a title. Use Mona Sans SemiBold (600) in sentence case for action buttons, tabs, form labels, selectors, status controls and navigation links; use Medium (550) for the desktop admin navigation. Use Mona Sans Regular/Medium (400–500) for body copy, field values and helper text. Data labels, player/roster names and numeric results may use purposeful heavier weights for scanability (e.g. scores and winning names), never Anton. This includes authentication, intro, home, all admin pages, public fixtures/results/rankings, Watch Live, player dashboard and practice/scorer views. Reuse the global body, title, number and control-weight tokens rather than adding local font families. The detailed contract is in [docs/TYPOGRAPHY.md](docs/TYPOGRAPHY.md).
- Keep title styles short and clear. Use Mona Sans for all text players must read quickly while scoring at tablet distance. Use Mona Sans Medium (550) in sentence case for desktop admin sidebar navigation and sign out; keep Anton Regular (400) for main headings. On the admin overview, use Mona Sans SemiBold (600) in sentence case for form labels, participant/format/board choices, primary actions, player and finance links, Calendar, and the Club breadcrumb. At phone widths only (650px or below), use the single-line label Round robin + K/O rather than the full combined-format name in both the admin overview and doubles/team fixture editor, and Reset rather than Reset access in the player-card controls. Keep full accessible action names and tablet/desktop labels. The floating dock uses Sunset Orange only for the More icon, off-white for its label, and the standard blue selected state when its dialog opens. Record payment and Add expense use equal-sized controls with at least 17px type on tablets/desktops; on phones only, use matching responsive 12–14.5px single-line type and compact icon spacing while keeping comfortable tap targets. Finance activity and bank transaction rows put the transaction icon, description and date on the heading row, a vertical rule between description and date; the second row contains category/member details on the left and the amount and navigation arrow on the right. Keep Club Control, Create Fixtures, Players and Finance headings in Anton. Retain Lucide outline icons; use a shield crest for the Teams register/navigation (distinct from Players), and a workflow icon for the combined round robin + knockout format.
- Use Mona Sans proportional lining numerals for all numeric data. Keep the zero open and unslashed (disable zero and tnum font features); use fixed grid/column alignment rather than tabular glyphs for comparison. Preserve the existing large score hierarchy and centered/right-aligned numeric columns.
- Prefer sentence case, plain labels, and direct action names. Keep the fixture, player names, current score, and next action visually distinct.

## Composition preferences

- Do not place eyebrow labels or pills above titles.
- Do not add an explanatory sentence directly below a title. Put necessary instructions beside the relevant control or in the relevant section.
- When a visual separator is needed between short labels or values, use a vertical rule (`|`). Do not use hyphens or dashes as decorative separators. This preference does not change normal hyphenated words or Markdown list syntax.
- Do not use gradients unless the user specifically asks for them.

## Surfaces, glass, and 3D

- Build hierarchy from the dark canvas, calm raised surfaces, clear separators, and strong active states. Do not put every item in an identical rounded card.
- Use frosted surfaces when they clearly show a layer above the event or board view, such as a modal, compact live-status panel, or floating navigation. Keep dense fixtures, score entry, and standings on stable, high-contrast surfaces. Provide a solid-surface fallback when blur is unavailable or costly.
- Use 3D to give the brand or an overview screen a distinctive dartboard or club-night moment. Keep the main scoring path fast, legible, and dependable without 3D. Any 3D treatment needs a still fallback, a reduced-motion path, and a lighter-device behavior.
- Use dartboard rings, throw paths, and board markers as information-bearing details. Avoid adding them as background decoration behind text or tables.

## Motion and interaction

- Page navigation lets ready, prefetched destinations commit directly without a loading screen. A route taking longer than 180ms, a route-level skeleton or navigation from an open modal uses an opaque midnight cover, with the loading label delayed until needed. The fixed cover does not open or close a native modal, hide destination layout or move focus. Reveal the settled destination underneath with one 260ms opacity fade; no overlapping previous page. Same-route filters, live scores and normal dialog updates are unchanged. Restore the one-use document handoff only if it was actually shown. Honour reduced motion and recover on a stalled navigation. Warm landing fonts before Enter completes.
- Sign in and intro Enter use the same translucent dark-orange track and left-to-right Sunset Orange fill. Keep the button stationary, its dimensions unchanged and its label legible using clipped white/dark contrast. Use one frame-driven orange fill instead of competing CSS/custom-property animations; paint its movement via a compositor-friendly scale, and pause decorative sign-in background drift while the fill is active. The visible fraction advances continuously with a bounded per-frame pace, stops at 84% while waiting, and only real success continues to 100%. Hold the full frame for 650ms before navigation. Enter fills for about 2.5 seconds while fonts warm, Sign in takes at least 1.6 seconds of visible progress; its entrance animation runs only while idle and never replays during the fill or completed hold; desktop progress is an intentional color-only exception to reduced motion, so disabling Windows animations cannot turn Enter or Sign in into a jump. Keep all other reduced-motion preferences intact; touch-only reduced-motion layouts retain static feedback. Auth failure restores the normal button with the existing error and retry. Never imply a measured percentage or fill to completion while authentication is still pending.

- Data-loading modals must open at their intended responsive width and height immediately. Show a content-shaped skeleton inside that reserved space while reads are pending, then replace it in place; do not open a small dialog and expand it when data arrives. Keep header and close controls available, preserve scroll containment on small screens, respect reduced motion, and use the same reserved size for empty or error states. Use compact sizing for synchronous confirmation dialogs. Reuse the shared data-loading modal and DialogSkeleton styles.

- Make interaction states feel immediate: claim, start, score, undo/correct, finish, and release should each visibly confirm what changed.
- Solid Sunset Orange actions use #FF7A1A at rest, #E66A12 on hover with a subtle orange glow, and #CC580D when pressed with an inset shadow. Keep dark text legible, disabled states unchanged, and avoid brightening filters or blue overlays on orange actions. Apply the shared orange-action state tokens across all pages.
- On mouse and touch, suitable buttons, navigation/action links, tabs, summaries and clickable rows should feel like they indent into the surface with short inward movement and inset shading. Use rounded press surfaces (shared 10px radius where no existing radius is defined); keep existing pill/circle shapes and flat table/row separators at rest, round their pressed surfaces. No rectangular tap highlight; preserve visible keyboard focus, disabled states and static inset feedback with reduced motion. Solid orange actions keep their dedicated orange press treatment. Fixture and draft deletion share the same compact confirmation, centered full-width actions, and Cancel as the safe default. Open + Create lineup in place as a roster-creation dialog on top of the existing selection; retain fixture selections. Use equal-width Competition lineups and Saved rosters tabs, starting in Competition lineups with no register read until Saved rosters is requested. Create competition-only lineups by default; optionally save reusable lineups to the Team register atomically with the competition. In the creation dialog order member tabs Registered (default), Guests, Lineup; editing opens Lineup. Delete saved roster templates with the shared confirmation and actual register record deletion, without altering saved event snapshots or accounts.
- Choose one or two signature moments for a screen. Use short, purposeful movement for selection, transitions, and result confirmation; avoid perpetual movement and bounce effects.
- Respect reduced-motion preferences with low-amplitude ambient movement and opacity-only transitions. Motion must not delay a scoring action or obscure a changing score.
- A visual control must correspond to a real action and state when implementation begins. Prototype values must be clearly labelled as examples.

## Screen priorities

### Organiser and event setup

Use an equal-sized two-by-two format grid: Round robin, Knockout, Double elimination, and Round robin + knockout. The combined format keeps its established meaning. Singles, Doubles and Teams are separate equal-width participant types. All participant types and competition formats share the fixture list and editor header, tabs, workspace, bracket, Round settings and Board access card. Publish/Remove from public schedule and View public fixtures are ordinary header actions beside Save/Start, never a separate status card or list-row action. Public visibility is independent of active/completed state; hiding an event never deletes or resets data and does not interrupt its private admin or authorised scorer access. A hidden event stays hidden when its round starts or finishes until explicitly republished. Doubles can activate a schedule before scoring is implemented; Teams can publish a schedule but cannot start or score yet. The public knockout match header uses green text for Ready; keep Next, Live and Final unchanged. The admin Team register uses an ordered lineup and equal-width Doubles/Teams controls, with registered players and name-only guests selectable in a fixed-height modal. Reuse roster membership snapshots, preserve historical lineups, and load the team register with bounded name-prefix cursor pages.

Use a guided sequence for league, event, format, players, groups, and activation. Reveal advanced settings when they matter, retain clear summaries of the chosen rules, and make manual placement easy to inspect before a round starts. The Create fixtures player picker uses two equal-width full-row Registered players and Guests tabs, one combined count (2–64 participants), an inset scrollable list with native scrollbar arrows where supported, and the existing reserved loading height. Preserve selections across tabs. Guests can be selected from the name-only guest register or pasted one full name per line. Store guest name snapshots on the event for fixtures, scoring and results; never include guest identities in registered-player rankings or require guest-register reads during play. Save newly introduced guest records once with the event; registering a guest later creates a registered player for future events without altering past guest results.

### Shared board tablets

Design for the three club boards and their companion tablets. Make player names, remaining scores, active player, leg state, and the most likely next action readable at a glance. Use large touch targets, visible claimed/available fixture states, and clear feedback when another tablet changes the event.

### Watch Live board overview

- At desktop pointer widths, maintain the numbered board order, give boards with a match more width, and compact finished or idle boards to their natural content height. Keep last-match scores and idle/ready status visible; preserve the established phone and tablet layout. A stale board heartbeat is labelled Board idle on Watch Live, while a failure to retrieve the feed is Reconnecting.

### Fixtures, groups, and rankings

Keep round-robin pairings, match order, group identity, completion, and rank legible. Preserve a way to inspect the full table on narrow screens; do not shrink names or scores until they are hard to read. Keep live state and completed results visually distinct. Public fixture tabs expose every planned round, with clear Upcoming, Live and Complete labels; an upcoming knockout shows its anonymous bracket structure until the organiser starts it. Watch Live competition selectors show names only. Match Results and Competition Rankings event selectors show the competition name followed by the date, without the time. The public Rankings page has equal-width Club rankings and Competition rankings tabs. Match Results, Club Rankings and Competition Rankings use the same two-line hero title geometry, type scale and positioning so switching records views does not change the hero height. Preserve existing annual club eligibility and season points. Competition rankings include all event participants, including guests and league-excluded rounds, with year/event/round/group or stage filters. Group positions must match official group standings; knockout places reflect actual finishing order and tied elimination stages, never aggregate win count. Do not assign final places to an incomplete knockout or invent a cross-group ranking for earlier-round players. Overall event statistics combine completed games across rounds, while standings come from the latest played phase. Reuse cached match totals and read only the selected competition's visit logs; filtering rounds/stages does not fetch or write data. Keep scrollbars on inner scroll areas, inset from the rounded outer cards/dialog borders. Use the native themed scrollbar and arrows where supported; do not hide a required scrollbar or add one when the content fits.

## Anti-generic review

Before accepting a screen, check that its structure comes from the club workflow and not from a reusable SaaS starter. In particular, question automatic use of a centered hero, repeated feature-card rows, all-caps labels, glows without a state purpose, identical cards, generic stock photography, fake testimonials, or motion on every element. Follow the composition preferences above for titles, separators, and gradients.

## Review gates for future UI work

- Check the actual rendered screen at desktop and tablet widths; inspect landscape and portrait behavior where relevant.
- Confirm that names, scores, fixture states, focus, and primary actions remain clear at the point of use.
- Check keyboard focus, accessible labels, contrast, reduced motion, and touch target size.
- Review the main interactive states, including empty, loading, unavailable, reserved, active, completed, and recoverable error states where they apply.
- Revisit this direction with the club as detailed workflows and real tablet conditions become known.
