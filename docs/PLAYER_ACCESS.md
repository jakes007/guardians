# Player Register and Account Access

The admin player register is the authority for who can create a Guardians player account. Player contact details are read and written by authenticated server actions. Firestore client access remains denied by the project rules.

## Player record

Each `players/{playerId}` document stores the registered first name, surname, cellphone number, normalized email address, Firebase Auth UID when linked, link and audit timestamps, and the administrator UID that created or last updated it.

The `playerEmailIndex/{sha256(normalizedEmail)}` and `playerAuthIndex/{sha256(firebaseUid)}` collections provide private, deterministic lookups. They contain only a player document ID and link metadata. They are not exposed to browser code.

## Access flow

- An administrator registers a player before account setup.
- Google sign-in must return a verified email that matches the registered email.
- Email and password sign-up checks the register before creating an identity. Firebase sends an email verification link. A member session is only issued after the user signs in with the verified address.
- The transaction links one verified Firebase identity to one player record. A Firebase identity cannot claim a second player record.
- A signed-in player request must re-check the player mapping. Unlinking therefore revokes access even if a refresh-token revocation request fails.

## Administrator actions

Editing a registered email updates the private email index and releases any existing account link. Unlinking retains the player record and allows a later sign-in to link again. Deleting removes the player profile and its private indexes, while leaving existing match documents unchanged.

All mutations require the active administrator session, same-origin requests, bounded input validation, uniqueness checks, and server-side rate limits. No Firebase Admin credential or API key is sent to the browser.
