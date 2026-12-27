# Guardians: live Firestore rehearsal — 27 December 2026 (SAST)

## Verified recovery and safety

- Firebase console for Guardians Dart Club (`dartsapp2026`) showed Spark, current quota period Dec 27–28 PST, initially 31 reads; the public `/api/watch` endpoint returned HTTP 200 after yesterday's quota outage.
- Vercel showed the current, Ready, production deployment for `guardians-darts.vercel.app` was `80cb455c426d875d6c048243436128e63366cc7a`, matching GitHub main and the tracked local checkout.
- Basil explicitly approved synthetic live matches, and signed into the existing administrator account. All new competition data was labeled TEST/TESTLOAD: two separate competitions, twelve fictional guests, six fictional pair rosters. Both rounds excluded league statistics. No existing member/guest identity, login credential, subscription, finance/bank transaction, or unrelated fixture was edited/deleted, no push/email sent, no billing/plan/rule changes. Only the new fictional test fixtures, their scorers/records, temporary test board access and ordinary application workflows were used.
- Three independent test-only scorer sessions used the app's normal `/api/board` join/live/open/record/leave workflow (separate cookie jars, no raw database writes). Visits were spaced ~11 seconds plus request latency; legal 501 double-out scores and checkouts were accepted by the app. Public/admin pages were observed in the actual browser, including Basil's additional real spectator viewing in Stage 1.

## Functional results (observed)

| Stage | Scoring runtime | Boards | Saved matches / legs | Retained visits | Board API requests | Successful mutation requests |
|---|---:|---:|---:|---:|---:|---:|
| Singles, first to 1 | 189 s | 3 | 3 / 3 | 34 | 69 | 52 |
| Doubles, first to 2 | 366 s | 3 | 3 / 6 | 69 | 111 | 89 |
| Combined | 555 s (9m 15s) | 3 at a time | 6 / 9 | 103 | 180 | 141 |

The retained-visit count excludes two extra accepted visits subsequently undone and replayed (one per stage). Successful mutation requests include normal join/open/leave, score edits/undo, next-leg/finish, and the singles pause/rejoin/resume; **they are app requests, not Firestore document writes**.

- Singles finals: 1–0, 0–1, 1–0. Exact combined averages respectively 93.94/70.00, 62.67/93.94, 93.94/70.00. After undo/replay on Board 2, Board 3 paused, left, joined again, resumed and retained all five prior visits. All finishes were verified through authoritative app state.
- Doubles finals: 2–0 on each board, exact match averages 93.94/65.64. Different initial partner orders were confirmed; undo/replay retained partner rotation; next leg changed starter while preserving original per-pair order and the 1–0 lead. All six legs completed.
- Actual public pages: Watch Live showed three simultaneous live scores, correct next-to-throw names, checkout/winner and Final state; the live detailed view and visit history rendered. Public fixtures opened match stats; the doubles history offered Leg 1, Leg 2 and combined Match, individual player statistics, prior-leg visit history. Both admin and public fixture rows showed the 1–0 leg lead while doubles leg 2 was in progress (admin tab was refreshed after background throttling). Admin and public final results/averages matched the saved outcomes.
- Active viewer counts were observed increasing from 1 to 3 (singles) and to 4 (doubles header, 3 on Board 1) during a brief ramp using real browser pages. A further three detail tabs were opened near the end of doubles; six or twelve simultaneous active sessions were not established/verified. Basil independently switched public games and checked stats during singles. No 12-viewer high-load claim is made.
- All test board sessions explicitly left (including normal rejoin); public cards confirmed Final, admin retained all six results. Both TEST fixtures were then removed from the public schedule without deleting results; round-robin rounds remain unfinished because not all 15 scheduled matches were played. All our spectator tabs were closed. This is deliberate cleanup for a limited load rehearsal; test rows/guests/rosters remain available for Basil to inspect/remove.

## Actual Firebase aggregate observations (not modeled reads)

The Firebase console totals cover the **whole project/current daily quota**, not one competition or one scorer. They include real spectators, test setup, roster/user-interface activity, unrelated existing app traffic, and console activity. Dashboard values are rounded once large; display is delayed (Google Cloud Firestore operation metrics may take several minutes to appear). “No data” is not a measured zero.

| Observation | Reads | Writes |
|---|---:|---:|
| Quota restored, before testing | 31 | No data |
| Singles pre-scoring baseline (after initial setup) | 256 | 18 |
| Mid-singles | 386 | 27 |
| Immediately post-singles | 766 | 53 |
| Pre-doubles after six-pair creation and draft/start | 2.4K | 163 |
| Doubles first-leg boundary | 2.6K | 176 |
| Doubles second leg | 3.1K | 244 |
| Immediately post-doubles | 3.4K | 304 |
| Delayed follow-up ~11:28 SAST, after cleanup | 4.2K | 385 |

Deletes displayed “No data”; no quota errors observed. The provisional post-singles aggregate change was +510 reads / +35 writes, before provider lag settled. The immediately observed doubles interval was approximately +1,000 reads / +141 writes, also before full lag settled. The combined conservative cap was 5,000 additional reads (from 256, about 5,256 total), 1,000 additional writes and 35,000 total reads; the load stopped below the cap (latest 4.2K total, approximately 3.94K additional reads). No deliberate quota exhaustion.

Vercel's Hobby team overview at pre-test showed approximately 55K/1M function invocations, 51m20s/4h Fluid Active CPU, 94K/1M CDN requests; these are aggregate rolling usage, not attributable per-game deltas. RTDB usage dashboard was not verifiable in this run, nor could authorized service-account Cloud Monitoring read metrics (403). No access grant or plan change was attempted.

## Representative event budget (estimate only)

The ~6.1-minute doubles scoring interval's provisional aggregate increase of ~1,000 reads would extrapolate linearly to ~19.7K over 2 hours and ~39.3K over 4 hours at the same activity rate. This is a rough stress extrapolation, **not an estimate of precise billing or a guarantee of a full competition day**: starts, registry reads, delayed metrics, background polling/viewers and other app use inflate or change the short window, and real visit cadence varies. The delayed follow-up increased the whole-project total by ~1.8K from the pre-doubles displayed baseline; assigning that entire amount to the same 6.1-minute scoring interval instead gives a conservative ~35.4K over 2 hours and ~70.8K over 4 hours. Neither is a clean rate because the window includes lag and other operations. The delayed total itself is about 8.4% of the daily 50K reads and 1.9% of 20K writes; from the 256/18 pre-scoring baseline today's whole-project delta was ~3.94K reads / +367 writes. A longer representative competition might fit, but these short, confounded measurements do not establish that. The daily 50K free read limit leaves little margin at the high end of longer-event extrapolations.

Next: on a quieter quota day, do an isolated 15–20-minute controlled three-board replay with 1, 3, 6 viewers and precise time-aligned monitoring (no 12-viewer test until headroom is verified). Capture pre/post idle baseline and provider metric lag/aggregation before calculating read rates. Monitor Firestore and RTDB/Vercel usage together. If projected normal competition days approach 35K reads, measure projection cache-hit/rebuild ratios and remaining authorisation/registry/history/aggregation call sites before further optimization; preserve correctness, privacy, score latency, and no-paid-plan constraint. No code changes or further load were made by this report.
