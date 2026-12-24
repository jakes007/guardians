# Competition expansion roadmap

Agreed with Basil on 23 December 2026 (South Africa). Implement and test each phase before enabling the next. Existing singles events, scoring, results and rankings must remain compatible.

## Phase 1: tournament setup

- Round robin, Knockout (single elimination), Double elimination, and Round robin + knockout in an equal-size 2 x 2 picker. Keep the existing combined option.
- Double elimination: first loss moves to losers bracket, second loss eliminates. Winners and losers bracket champions meet in the grand final; only a losers-bracket win requires a reset final. Reuse the existing bracket, rules, board workflow, and ranking logic.
- Participant type is a separate axis: Singles, Doubles, Teams. Unsupported modes must not enter scoring or rankings until their scoring workflows are complete; doubles scheduling is permitted as its own phase.

## Phase 2: participant rosters

- Team register implemented independently of live scoring: create/edit/delete reusable named Doubles and Teams rosters with ordered member slots. A snapshot helper copies a lineup and roster revision before future fixture integration. No new mode is active in the scorer yet.

- Doubles: exactly two players.
- Teams: flexible sizes (e.g. four or six), not hard-coded. Registered and guest players; reusable named team rosters and event-specific lineup snapshots. Preserve past results if a roster changes.
- Any supported tournament format can eventually run with any supported participant type.

## Phase 2b: draft fixture setup

- Singles, Doubles and Teams are selectable participant types in Create fixtures. Choose any of the four tournament formats and at least two lineups of the matching type. New lineups default to competition-only and stay local until the draft is saved. An optional checkbox saves them as reusable Team register templates in the same event transaction. Edit/remove temporary lineups in the competition picker. Saved rosters are a separate lazy, cursor-paginated, briefly cached tab; overlap between opposing lineups is rejected.
- Save a private draft with immutable copies of ordered roster membership and the roster revision. Preview round-robin groups or knockout stages, change group count/qualifiers, shuffle/reorder lineups, and select boards. A combined knockout uses undecided qualifier placeholders. The team draft is stored separately from the singles scoring plan.
- Enforce the scoring boundary server-side: no live board access, scoring or public results/rankings until the scoring phase is implemented. All formats can publish a saved schedule; only doubles can activate a schedule before scoring is implemented. Edits reuse existing lineup snapshots; newly selected roster revisions and new temporary registered member IDs are batched. Revision zero denotes a competition-only lineup, positive revisions denote saved templates. New guests are registered only on fixture save, once per identity. No registry writes for a temporary lineup, and no player/guest rereads for unchanged snapshots. Optional saved rosters, guests and the event are committed atomically. Deleting a reusable roster removes only its Firestore teamRosters document after checking its revision; saved event snapshots, player/guest accounts, and match history remain untouched.

## Phase 2c: doubles scheduling and activation
- Publish or remove a saved fixture from the public schedule in the fixture editor header, never the fixtures list. All formats (Singles, Doubles and Teams) share these controls. Visibility changes read the parent event and write only its publication fields when necessary, without revision, status, round, game, roster or credential changes. A hidden event stays hidden through start/finish; the admin and authorised scorer retain access. Public event lists, brackets, Watch Live, results/rankings and direct match reports respect the visibility flag. Public views update on their normal refresh/cache intervals. Doubles can activate its first round using a revision-checked transaction; return to the saved schedule before changing settings. Team schedules may be published but cannot activate or score.
- Club Events links to the published doubles fixtures (including upcoming events). Public and admin brackets use the same generated draw; combined knockout remains anonymous until qualification. Clicking an assigned pair or team name opens the saved event lineup, without reading the register. The public projection maps only the ordered member display names to round-local slots; no member/roster IDs, contact information or account data are sent. Active doubles schedules appear in Watch Live Up Next and the admin Live boards panel; there are no fake board games or scores, and board joining is unavailable until the scorer supports doubles. Schedule-only views poll at a slower interval, without any game, station or player reads. Singles results and rankings are unchanged.
- Doubles and Teams settings persist game (101–9901), double-in/out, match order/averages/participant-specific league-stats flags, placement, knockout roster count (unselected lineups remain reserves), group size, auto advance, editable stage labels, and round-level First to / Best of legs (1–99), optional individual knockout stage overrides, and round-robin draw and match-points flags and win/draw/loss values (0–9999). Combined events have independent round-robin and knockout rules; default changes reset stage overrides just like singles, and draw edits retain overrides by stage name when the stage remains. Existing drafts retain first-to-one with no draw or points, without a migration write. Public scheduled brackets carry these rules, including undecided qualifier placeholders where applicable. Event name, details and season points are saved separately from scoring. Board passwords are salted/hashed and encrypted for admin reveal in a separate preparation field; current schedule activation does not create scorer credentials. The Teams format remains scheduling-only, and league-stat flags must never merge pair/team averages into individual singles rankings. A rules-only save reads the event once and writes it once only if changed; scoring is still not enabled. The next phase must connect actual scoring to this active schedule, preserving the lineup, saved rules and stable match order; do not mark scheduled games as played.

## Phase 3: shared-score games

- In doubles, trebles, and team legs, opposing sides each share their own configurable 01 remaining score. Players take turns in a defined rotation; attribute visits and checkout to the actual thrower. Support undo, correction, reconnect and live display.
- Keep individual singles rankings separate from doubles and team rankings. Do not mix team score averages with individual singles averages.

## Phase 4: configurable team match sheets

- Reusable ordered match templates: singles, cross singles, doubles, cross doubles, optionally trebles (rarely used), and team legs (all designated team members take turns at a shared 01 score).
- Assign actual players to lineup slots on competition night. Cross pairings can be defined by slots rather than assuming the same positions meet: e.g. A1 vs B2; A1/A2 vs B3/B4.
- Configurable starting 01 score, double-in/out, legs target and order for each sub-game. Team legs may be regular games or a decider triggered only when tied. Confirm overall team scoring and tiebreak rules with Basil before implementing.
- The overall fixture displays team score; inspect individual games and actual thrower statistics in the fixture details.

## Phase 5: public records and live views

- Integrate fixture brackets, board scorer, Watch Live, Results, Competition Rankings and club statistics without changing existing singles records. Show live updates and completed team match details. Separate rankings by participant type.
- Further choices to confirm before each phase: lineup and substitutes policy, exact rotation and checkout rules, team match points and decider rules, rankings eligibility.

## Data and UI rules across all phases

- Always optimize Firestore reads and writes. Use scoped queries, small projections, cache and reuse stable roster/event snapshots, and batch or perform atomic writes only when needed. Avoid duplicate polling or rewriting unchanged data. Preserve live responsiveness and scoring integrity.
- For potentially large historical lists use database-level cursor pagination where appropriate; visual-only pagination does not reduce Firestore reads. Keep filtering/search correct across pages. The Team register reads 12 rosters plus one lookahead using a name-prefix cursor; previous pages are cached within the register, no polling, and unchanged roster saves avoid record writes. Existing name-only player and guest picker reads are lazy and briefly cached; add paginated member lookup as those registries scale. Do not paginate live board updates in a way that loses current scores.
- Preserve the Guardians palette and typography, rounded theme-consistent controls, responsive layouts, and full-size async modals with content-shaped skeletons. Test desktop, tablet and phone. Validate the server independently of the UI.
- Synchronize upstream GitHub changes before editing, run focused regression tests and the production build, then commit and push completed work.
