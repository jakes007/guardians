# Guardians: controlled three-board rehearsal – 28 December 2026 (SAST)

## Scope and baseline

- Production deployment Vercel Ready / Current, assigned guardians-darts.vercel.app: commit 8241f4ccf295f8014dc3455637beba5b449cd544. It retains the fefafe3 cost optimization; new external-display and keyboard refinements are separate local worktrees and were not deployed during this test.
- Firebase Spark Dec 28–29 Pacific quota period showed 853 reads, 76 writes, 8 deletes before sign-in/setup; 982 reads, 80 writes, 8 deletes immediately before the controlled API rehearsal. These are delayed whole-project metrics, not exact billable counts.
- Prior Dec 27–28 calendar-day chart showed approximately 11K reads, 2.7K writes and 22 deletes. Basil reported about 30 real legs over 4 hours on one board (two players, three round robins of 10 legs), in addition to the earlier 9 simulated legs and other tests. Deleted match results do not erase earlier operation metrics. Calendar-day bucket is not identical to Pacific quota period.
- Reused existing fictional TEST – Firestore load 2026-12-27 S1 event, three unused 501 singles matches 13, 14 and 15, all six participants fictional TESTLOAD guests, league stats off. Basil set new disposable event-only board code. Exact fixture was temporarily published only for this rehearsal and hidden again afterwards. No actual club member, bank, financial, login, notification, billing, rules or security settings were modified.
- First short setup attempt joined/opened each board but local validation rejected the ordinary visit before transmission (checkout dart count is 0 for ordinary visits). All three sessions were released; no visit was recorded; corrected runner then reused the same unfinished matches.

## Measured application-level transactions

| Interval | SAST time | Boards | Visits confirmed | API activity |
|---|---|---:|---:|---|
| Setup | 19:37:53–19:38:08 | 3 | 0 | 3 joins, 3 opens, 6 live reads |
| A: scorer only | 19:38:08–19:39:35 | 3 | 15 | 15 record + 15 live refresh requests |
| B: scorer + 3 simulated spectators | 19:39:35–19:41:16 | 3 | 15 | 15 record + 15 live refresh; 75 signal, 28 Watch feed, 11 viewer joins/moves/heartbeats, 18 viewer count, 3 match-history requests |
| Checkout/cleanup | 19:41:16–19:41:27 | 3 | 3 | 6 record + 6 live refresh, 3 viewer leaves, 3 board leaves |

- Phase B peak public viewer count verified 3, with independent simulated IDs. Used the normal app signal/read/heartbeat API at ordinary client cadence; switched each to an individual board and requested history. These were API-level simulated spectators, not three independently operated physical devices.
- All three matches saved 1–0, exact averages 93.94 / 60.00. Confirmed all boards released via normal app API and separately admin showed Offline. Admin bracket reflected all new results. Verified Removed from public schedule; no results were deleted. No retries of scoring commands after success, no quota or HTTP errors.
- Corrected run used conservative in-script **estimates**, not observed billed totals: setup 45 reads/21 writes; Phase A 135 reads/75 writes; Phase B 486 reads/75 writes (includes conservative 12 reads per public feed, 5 per history query); finish/cleanup total run 723 reads/204 writes. Existing trace disabled; estimated counts purposely overcount some cached and batched operations; they omit external activity or unrelated internal billing, so cannot substitute for Firebase metrics. First aborted setup and admin UI are not included.
- Both phases had equal 15 visit counts, but duration and contextual overhead differ. A clean billed per-scorer vs per-spectator attribution is not established. Browser access interruptions prevented time-aligned Cloud Monitoring; do not claim measured per-phase savings or four-hour guarantee. Aggregate console confirmation still pending as of ~19:44 SAST. No further load was generated.

## Recommendation

No additional blind database refactoring or paid upgrade. Capture the settled aggregate from Firestore Usage, avoiding Data viewer and keeping other app activity closed where possible. Monitor a real competition with all boards and spectator load before declaring a full club night guaranteed to fit. Never compromise authoritative scoring, privacy, or accepted visits just to reduce counts.


## Delayed actual aggregate observation

At approximately 19:53 SAST the refreshed Firebase Spark Usage panel for Dec 28–29 PST showed 1.8K reads, 214 writes and 11 deletes. Compared to the 982/80/8 pre-run reading this is approximately +818 reads (rounded), +134 writes and +3 deletes for the whole project, including aborted setup, scoring, viewers, cleanup and any concurrent activity. Roughly 3.6% of free 50K daily reads and 1.07% of free 20K writes used at this checkpoint. The estimate is encouraging and well below the cap; no further load or per-phase billed attribution is warranted from this aggregate alone. No additional real data was accessed.
