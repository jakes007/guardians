# Live spectator presence

Guardians uses the separate locked Realtime Database in Belgium for anonymous viewing-session counts. Spark billing is unchanged. The server credential needs read/write access to this database, while direct clients continue to have no access. The existing custom Guardians server role has only the Realtime Database instance get and update permissions added. Server read/write and unauthenticated denial were verified with an isolated temporary record; the feature is active. The database is never used for scoring, player identity, results, or historical visits.

The existing public /api/watch feed issues a short-lived HMAC ticket for only the currently published matches and the overview. The viewer API validates that ticket, same-origin mutation requests, a random per-view UUID and a bounded process-local abuse limit. Only the aggregate viewer counts leave the server. No names, account IDs, IP addresses or browsing history are written to the database.

Visible spectator pages create their own temporary session, refresh every 45 seconds, and attempt a leave on hide or close; switching boards updates the same viewing session. Abandoned sessions expire after 90 seconds. The server counts and deduplicates only the three current minute buckets, caches the result, and removes obsolete buckets in bounded batches. No Firestore queries or writes are added. Failed count fetches hide the badge rather than inventing zero.

Overview displays total viewing sessions; each live board and the detailed/Scores Only views display that match's approximate session count. Multiple browser sessions can represent the same person. This is not a historical analytics system.
