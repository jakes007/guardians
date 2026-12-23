# Competition expansion roadmap

Agreed with Basil on 23 December 2026 (South Africa). Implement and test each phase before enabling the next. Existing singles events, scoring, results and rankings must remain compatible.

## Phase 1: tournament setup

- Round robin, Knockout (single elimination), Double elimination, and Round robin + knockout in an equal-size 2 x 2 picker. Keep the existing combined option.
- Double elimination: first loss moves to losers bracket, second loss eliminates. Winners and losers bracket champions meet in the grand final; only a losers-bracket win requires a reset final. Reuse the existing bracket, rules, board workflow, and ranking logic.
- Participant type is a separate axis: Singles, Doubles, Teams. Unsupported scoring modes must remain draft-only until their data and scoring workflows are complete.

## Phase 2: participant rosters

- Team register implemented independently of live scoring: create/edit/delete reusable named Doubles and Teams rosters with ordered member slots. A snapshot helper copies a lineup and roster revision before future fixture integration. No new mode is active in the scorer yet.

- Doubles: exactly two players.
- Teams: flexible sizes (e.g. four or six), not hard-coded. Registered and guest players; reusable named team rosters and event-specific lineup snapshots. Preserve past results if a roster changes.
- Any supported tournament format can eventually run with any supported participant type.

## Phase 2b: draft fixture setup

- Singles, Doubles and Teams are selectable participant types in Create fixtures. Choose any of the four tournament formats and at least two lineups of the matching type. New lineups default to competition-only and stay local until the draft is saved. An optional checkbox saves them as reusable Team register templates in the same event transaction. Edit/remove temporary lineups in the competition picker. Saved rosters are a separate lazy, cursor-paginated, briefly cached tab; overlap between opposing lineups is rejected.
- Save a private draft with immutable copies of ordered roster membership and the roster revision. Preview round-robin groups or knockout stages, change group count/qualifiers, shuffle/reorder lineups, and select boards. A combined knockout uses undecided qualifier placeholders. The team draft is stored separately from the singles scoring plan.
- Enforce the draft-only boundary server-side: no publishing, live board access, start or public results/rankings until the scoring phase is implemented. Edits reuse existing lineup snapshots; newly selected roster revisions and new temporary registered member IDs are batched. Revision zero denotes a competition-only lineup, positive revisions denote saved templates. New guests are registered only on fixture save, once per identity. No registry writes for a temporary lineup, and no player/guest rereads for unchanged snapshots. Optional saved rosters, guests and the event are committed atomically. Deleting a reusable roster removes only its Firestore teamRosters document after checking its revision; saved event snapshots, player/guest accounts, and match history remain untouched.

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
