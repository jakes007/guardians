import 'server-only';

import { createHash, randomUUID } from 'node:crypto';
import { services } from './guardians';

export type PlayerRecord = {
  id: string;
  firstName: string;
  surname: string;
  cellphone: string;
  email: string;
  linked: boolean;
  createdAt: number;
  updatedAt: number;
};

type PlayerData = Omit<PlayerRecord, 'id' | 'linked' | 'createdAt' | 'updatedAt'> & {
  emailNormalized: string;
  authUid?: string | null;
  linkedAt?: number | null;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
  updatedBy?: string;
};

const normalizedEmail = (email: string) => email.trim().toLowerCase();
const emailIndexId = (email: string) => createHash('sha256').update(normalizedEmail(email)).digest('hex');
const authIndexId = (uid: string) => createHash('sha256').update(uid).digest('hex');

export function validatePlayer(input: { firstName: string; surname: string; cellphone: string; email: string }) {
  const firstName = input.firstName.trim().replace(/\s+/g, ' ');
  const surname = input.surname.trim().replace(/\s+/g, ' ');
  const cellphone = input.cellphone.trim().replace(/\s+/g, ' ');
  const email = normalizedEmail(input.email);
  const digits = cellphone.replace(/\D/g, '');
  if (!firstName || firstName.length > 60 || !surname || surname.length > 60) return null;
  if (!/^\+?[\d\s().-]+$/.test(cellphone) || digits.length < 7 || digits.length > 15) return null;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { firstName, surname, cellphone, email, emailNormalized: email };
}

function toPlayer(id: string, data: FirebaseFirestore.DocumentData): PlayerRecord {
  return {
    id,
    firstName: String(data.firstName || ''),
    surname: String(data.surname || ''),
    cellphone: String(data.cellphone || ''),
    email: String(data.email || ''),
    linked: typeof data.authUid === 'string' && data.authUid.length > 0,
    createdAt: Number(data.createdAt || 0),
    updatedAt: Number(data.updatedAt || 0),
  };
}

export async function listPlayers() {
  const snapshot = await services().db.collection('players').orderBy('surname').limit(500).get();
  return snapshot.docs.map((doc) => toPlayer(doc.id, doc.data()));
}

export async function savePlayer(
  input: ReturnType<typeof validatePlayer> extends infer T ? Exclude<T, null> : never,
  id?: string,
  actorUid?: string,
) {
  const { db, auth } = services();
  const playerId = id || randomUUID();
  const playerRef = db.collection('players').doc(playerId);
  const nextIndexRef = db.collection('playerEmailIndex').doc(emailIndexId(input.email));
  const now = Date.now();
  let revokeUid: string | undefined;

  await db.runTransaction(async (transaction) => {
    const [existingSnapshot, indexSnapshot] = await Promise.all([
      transaction.get(playerRef),
      transaction.get(nextIndexRef),
    ]);
    const oldData = existingSnapshot.exists ? existingSnapshot.data()! : undefined;
    if (id && !oldData) throw new Error('player_missing');
    if (indexSnapshot.exists && indexSnapshot.get('playerId') !== playerId) throw new Error('email_taken');

    const oldEmail = oldData?.emailNormalized || (oldData?.email ? normalizedEmail(String(oldData.email)) : '');
    const oldIndexRef = oldEmail ? db.collection('playerEmailIndex').doc(emailIndexId(oldEmail)) : undefined;
    const oldIndexSnapshot = oldIndexRef && oldEmail !== input.emailNormalized
      ? await transaction.get(oldIndexRef)
      : undefined;
    const authUid = typeof oldData?.authUid === 'string' ? oldData.authUid : null;
    const authRef = authUid ? db.collection('playerAuthIndex').doc(authIndexId(authUid)) : undefined;
    const authSnapshot = authRef ? await transaction.get(authRef) : undefined;

    if (authUid && oldEmail !== input.emailNormalized) {
      revokeUid = authUid;
      if (authSnapshot?.exists && authSnapshot.get('playerId') === playerId) transaction.delete(authRef!);
    }
    if (oldIndexSnapshot?.exists && oldIndexSnapshot.get('playerId') === playerId) transaction.delete(oldIndexRef!);

    const data: PlayerData = {
      ...input,
      emailNormalized: input.emailNormalized,
      authUid: authUid && oldEmail === input.emailNormalized ? authUid : null,
      linkedAt: authUid && oldEmail === input.emailNormalized ? Number(oldData?.linkedAt || now) : null,
      updatedAt: now,
      ...(oldData ? {} : { createdAt: now, createdBy: actorUid }),
      updatedBy: actorUid,
    };
    transaction.set(playerRef, data, { merge: true });
    transaction.set(nextIndexRef, { playerId, updatedAt: now });
  });

  if (revokeUid) await auth.revokeRefreshTokens(revokeUid).catch(() => undefined);
  return playerId;
}

export async function unlinkPlayer(id: string) {
  const { db, auth } = services();
  const playerRef = db.collection('players').doc(id);
  let revokeUid: string | undefined;
  await db.runTransaction(async (transaction) => {
    const player = await transaction.get(playerRef);
    if (!player.exists) throw new Error('player_missing');
    const uid = player.get('authUid');
    const authRef = typeof uid === 'string' ? db.collection('playerAuthIndex').doc(authIndexId(uid)) : undefined;
    const authIndex = authRef ? await transaction.get(authRef) : undefined;
    if (typeof uid === 'string') {
      revokeUid = uid;
      if (authIndex?.exists && authIndex.get('playerId') === id) transaction.delete(authRef!);
    }
    transaction.update(playerRef, { authUid: null, linkedAt: null, updatedAt: Date.now() });
  });
  if (revokeUid) await auth.revokeRefreshTokens(revokeUid).catch(() => undefined);
}

export async function deletePlayer(id: string) {
  const { db, auth } = services();
  const playerRef = db.collection('players').doc(id);
  let revokeUid: string | undefined;
  await db.runTransaction(async (transaction) => {
    const player = await transaction.get(playerRef);
    if (!player.exists) throw new Error('player_missing');
    const email = normalizedEmail(String(player.get('emailNormalized') || player.get('email') || ''));
    const emailRef = db.collection('playerEmailIndex').doc(emailIndexId(email));
    const uid = player.get('authUid');
    const authRef = typeof uid === 'string' ? db.collection('playerAuthIndex').doc(authIndexId(uid)) : undefined;
    const [emailIndex, authIndex] = await Promise.all([
      transaction.get(emailRef),
      authRef ? transaction.get(authRef) : Promise.resolve(undefined),
    ]);
    if (emailIndex.exists && emailIndex.get('playerId') === id) transaction.delete(emailRef);
    if (typeof uid === 'string') {
      revokeUid = uid;
      if (authIndex?.exists && authIndex.get('playerId') === id) transaction.delete(authRef!);
    }
    transaction.delete(playerRef);
  });
  if (revokeUid) await auth.revokeRefreshTokens(revokeUid).catch(() => undefined);
}

export async function linkVerifiedPlayer(uid: string, email: string) {
  const { db, auth } = services();
  const emailValue = normalizedEmail(email);
  const identity = await auth.getUser(uid);
  if (!identity.emailVerified || normalizedEmail(identity.email || '') !== emailValue) throw new Error('verified_email_required');
  const playerRefPath = db.collection('playerEmailIndex').doc(emailIndexId(emailValue));
  const authRef = db.collection('playerAuthIndex').doc(authIndexId(uid));
  const now = Date.now();
  await db.runTransaction(async (transaction) => {
    const [emailIndex, authIndex] = await Promise.all([
      transaction.get(playerRefPath),
      transaction.get(authRef),
    ]);
    if (!emailIndex.exists) throw new Error('player_not_registered');
    const playerId = String(emailIndex.get('playerId') || '');
    if (!playerId) throw new Error('player_not_registered');
    const playerRef = db.collection('players').doc(playerId);
    const player = await transaction.get(playerRef);
    if (!player.exists || player.get('emailNormalized') !== emailValue) throw new Error('player_not_registered');
    const existingUid = player.get('authUid');
    if (typeof existingUid === 'string' && existingUid !== uid) throw new Error('player_already_linked');
    if (authIndex.exists && authIndex.get('playerId') !== playerId) throw new Error('account_already_linked');
    if (existingUid === uid && authIndex.exists) return;
    transaction.set(authRef, { playerId, linkedAt: now });
    transaction.update(playerRef, { authUid: uid, linkedAt: now, updatedAt: now });
  });
}
