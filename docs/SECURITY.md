# Guardians Security Baseline

**Status:** planning baseline; these controls are requirements for implementation, not a statement that they are already in place.

## Purpose

Protect club accounts and personal information, prevent unauthorized changes to games and rankings, and keep a trustworthy record of every scoring action.

Guardians is intended for local club games with live scoring, player statistics, and rankings. The initial security model assumes one club. Any future multi-club use must add and enforce club boundaries throughout the data model and authorization checks before it is enabled.

## Proposed platform direction

The working proposal is Firebase Authentication for sign-in and Cloud Firestore for application data, with Vercel hosting the web application. This follows the useful foundation in ODA while tightening its authorization model. Confirm the identity and database providers before implementation; the requirements below apply even if another provider is chosen.

Authorization must be enforced by a trusted server or database policy on every read and write. Hiding a page, disabling a button, or checking a role in browser code only improves the interface and does not grant or protect access.

## Roles and access

Use the smallest set of roles that covers the club workflow. The initial proposal is:

| Role | Intended access |
| --- | --- |
| Public viewer | Read only explicitly published live scoreboards and rankings. No access to private profiles or internal scoring records. |
| Member | Read their own private profile and information made available to members; view public or member-visible results. Cannot assign roles or alter completed results. |
| Scorer | Record darts and match events only for games explicitly assigned to them, while those games are open. Cannot manage users or rewrite rankings. |
| Club administrator | Manage club configuration, member access, scorer assignments, and corrections that require administrative review. Privileged actions are audited. |

These names and visibility choices are provisional until the club workflow is confirmed. Do not create a general-purpose elevated role for convenience.

### Role assignment

- A trusted administrative workflow assigns and revokes roles. A browser request, user profile edit, registration form, or client-supplied role value must never grant privileges.
- Do not grant roles by matching an email address or by using fixed user IDs, hard-coded credentials, or a client-side test profile.
- New accounts start without scoring or administrative privileges. Account creation and access approval are separate actions.
- Store the authenticated identity separately from the player record. Link them through a trusted mapping that can be revoked without deleting the player's historical statistics.
- Keep one canonical source for authorization. If Firebase custom claims are used for coarse roles, remember that claim changes reach active sessions after token refresh; check current assignments for game-level permissions and account for that delay when revoking access.
- Guardians currently uses password sign-in for its administrator account without multi-factor authentication, at the club's request. Keep privileged access limited to explicitly active administrator records, enforce server-side authorization, apply rate limits, and use short-lived, revocable sessions. Recheck authorization when a role or assignment changes.

## Authentication and sessions

- Use the identity provider's supported sign-in, verification, password reset, and session revocation flows. Do not store passwords in Guardians data.
- Google sign-in creates or reuses a Firebase Authentication identity only. It does not create a player record or grant administrator access. Administrator access continues to require an active server-managed administrator record.
- Use clear generic sign-in errors so the interface does not reveal whether an account exists.
- Apply stronger session controls on shared club devices: do not leave a scorer signed in indefinitely, provide a visible sign-out action, and require a fresh sign-in or confirmation before privileged corrections.
- A local development shortcut must work only against an isolated emulator or test project with synthetic accounts. It must fail closed in preview and production builds.
- On authentication failure, expired sessions, or missing user profiles, deny protected actions and return the user to a safe signed-out state.

## Data and visibility

Classify information before exposing it:

- **Public:** only fields intentionally published for a live board or club ranking. Publish a separate, minimal view of live results rather than exposing the full internal match or member record.
- **Member-only:** profile and history fields the club decides should be visible to signed-in members.
- **Private:** contact details, account identifiers, access requests, role assignments, moderation notes, and administrative records. These are never part of a public scoreboard or ranking response.
- **Scoring record:** the individual events and derived match state. Access is limited to the assigned scorer, authorized administrators, and a narrowly defined public projection when a match is published.

Visibility can be changed by the administrator from any fixture editor. Removal from public schedule only changes the parent event visibility fields; stored results, rounds, visits, active scorer sessions and admin access remain intact. Public projections and direct match reports enforce the flag server-side; existing live/completed events remain public unless explicitly hidden. Public data already viewed or cached cannot be recalled, and normal refresh intervals apply. Hidden board links are still usable by an authorised scorer with the event password; unauthenticated board lookup returns no hidden event name.

## Live scoring integrity

Live scores and rankings affect the club's official record. Treat every scoring action as untrusted input until it is validated.

- Accept scoring actions only from an authenticated scorer assigned to that specific game, or an authorized administrator.
- Enforce the match state on the trusted side: only allow legal actions for an open game, reject updates after completion, and require an explicit administrative correction path for finalized results.
- Validate dart values, turn order, player assignment, game format, checkout rules, event sequence, and allowed state transitions against the configured match rules.
- Record scoring as an ordered event history with actor, server timestamp, game, sequence or version, and an idempotency key. Do not silently overwrite a previous event.
- Apply an undo or correction as a new auditable action that refers to the event being corrected and records the reason and actor. Preserve the original event.
- Calculate remaining scores, results, statistics, and rankings from validated events in a trusted transaction or service. Never trust totals sent by the browser as authoritative.
- Protect against duplicate submissions, retries, and concurrent scorers. A retry must not count a dart twice.
- Publish only the fields needed for a live board. A public board must not provide write access or reveal private member data.

## Database and server rules

If Firebase is selected:

- Require Firestore Security Rules for every collection. End with a default-deny rule and keep new collection access closed until explicitly reviewed.
- Keep authorization data writable only through a trusted administrative service. Security Rules must not trust a user's ability to change their own profile role or scorer assignment.
- Scope a scorer's access to the specific game assignment and permitted action, not simply to being a scorer or belonging to a team.
- Whitelist mutable fields and validate types, ranges, state transitions, relationships, and ownership on each write. A permission to update a document must not imply permission to change every field in it.
- Separate private records and internal event history from public scoreboard and ranking projections.
- Treat server credentials as highly privileged because Firebase Admin SDK operations bypass Firestore Security Rules. Keep them in Vercel's server-side environment only, with access limited to the required project and environment.
- Use Firebase App Check and provider abuse controls where compatible with the chosen client and server flows. App Check supplements authorization; it does not replace identity or Firestore Rules.

If another database is selected, use its equivalent row- or document-level policies and test them as the actual security boundary.

## Website and deployment safeguards

- Keep production, preview, and local development credentials and data separate. Use synthetic data in development and previews.
- Store secrets in the deployment provider's encrypted environment settings or a secrets manager. Never commit credentials, private keys, tokens, service account files, or populated environment files to the public GitHub repository.
- Review environment variable scope so production credentials are not exposed to preview deployments or browser bundles.
- Set security headers appropriate to the final framework, including a Content Security Policy, HSTS on HTTPS, frame restrictions, MIME sniffing protection, and a restrictive referrer policy.
- Validate input on the trusted side, use parameterized database operations, and apply request and account rate limits to sensitive operations.
- Avoid logging passwords, tokens, reset links, private profile fields, or full scoring payloads that include unnecessary personal data.
- Protect the production branch and review changes to authorization rules and deployment settings before release.

## Audit, recovery, and review

- Audit role changes, scorer assignments, administrative edits, corrections, game finalization, and ranking rebuilds. Record the authenticated actor and server time.
- Restrict audit-log reads and prevent ordinary users from altering or deleting audit entries.
- Define backup and recovery for the authoritative match event history before the first production season. Recovery must preserve event order and correction history.
- Before enabling real accounts or official results, review database rules and run positive and negative permission checks for every role and data path in an isolated test project.
- Revisit this baseline when roles, public visibility, scoring formats, or data providers change.

## Pre-release security gate

Guardians is not ready for production until the team has:

1. Chosen the identity and database providers and documented the production, preview, and development boundaries.
2. Confirmed which live results, names, histories, and statistics are public or member-only.
3. Implemented trusted role assignment and server- or database-enforced authorization.
4. Enforced the scoring event and correction rules above.
5. Verified that unauthenticated users, ordinary members, unassigned scorers, assigned scorers, and administrators each have only their intended access.
6. Confirmed the public repository and deployment contain no secrets or private production data.

## Platform references

- [Firestore security rules: avoid insecure configurations](https://firebase.google.com/docs/firestore/security/insecure-rules)
- [Firestore security rules: control access to specific fields](https://firebase.google.com/docs/firestore/security/rules-fields)
- [Firebase Authentication: custom claims and security rules](https://firebase.google.com/docs/auth/admin/custom-claims)
- [Firebase App Check](https://firebase.google.com/docs/app-check)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Vercel sensitive environment variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables)

- Doubles and Teams draft board passwords use a separate server-only salted scrypt hash and AES-GCM encrypted reveal value, bound to the event ID. Save only through authenticated, same-origin, rate-limited admin actions; reveal only on explicit admin request. The preparation field is never exposed in public projections and never authorises a live scorer session. Actual board credentials will be connected in the scoring phase.

- Last-login data is admin-only. A verified player sign-in uses the existing player-link transaction to record a newer timestamp, never a page-view or client-supplied time. For legacy linked accounts without a recorded login, read Firebase Auth metadata in batches of at most 100 UIDs; no extra Firestore reads or backfill writes. The existing authenticated link stream sends only registry IDs and numeric login timestamps, never Auth UIDs or credentials. Unlink or email changes clear the former account timestamp.

- Admin login toasts reuse the last-login timestamp; no extra presence document or heartbeat write. The Players page reuses its existing admin-authorized stream; other admin routes subscribe only to a bounded recent-login query while visible. Only display name, registry ID and timestamp are sent, never contact details, Auth UID or credentials. Historical events are not replayed, and logins are deduplicated locally.

- Player accounts allow at most two unexpired device grants in the existing playerAuthIndex document. A third verified login replaces the oldest, and a same-browser login replaces its own grant. Member grants expire after 30 minutes without meaningful interaction or at the existing two-hour absolute deadline. The cookie is bound to a random grant; old pre-grant player sessions require one fresh sign-in. Logout revokes only that member device; unlink/reset revokes all. Actual foreground input is coalesced into at most one activity write per two minutes, no idle presence heartbeat, no additional collection; each protected request and the existing dashboard stream enforce the grant. Admin and board credentials remain separate.

- Doubles activation is an authenticated revision-checked transaction: promote the saved event-bound board password and pair snapshots to the established scoring plan, create only the first round, and refuse to overwrite scoring data. Teams cannot score. Fixed member order is validated server-side, and each visit still uses the existing claim token/version and shared round/actions transaction. Public views receive only display names, round-local slots and scores; no member IDs, station credentials or action tokens. Individual totals derive from the same log, with no extra per-member documents or reads.
