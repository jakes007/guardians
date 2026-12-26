import 'server-only';

import { createHash, randomUUID } from 'node:crypto';
import {FieldPath} from 'firebase-admin/firestore';
import { services } from './guardians';
import {authLoginTime,validLoginTime} from './player-login';
import {registerMemberGrant,type MemberGrant} from './member-session-policy';

export type PlayerRecord = {
  id: string;
  firstName: string;
  surname: string;
  cellphone: string;
  email: string;
  linked: boolean;
  lastLoginAt?: number;
  /** At least one registered push device for the current linked account; undefined means unknown. */
  pushEnabled?: boolean;
  resetPending?: boolean;
  createdAt: number;
  updatedAt: number;
};

type PlayerData = Omit<PlayerRecord, 'id' | 'linked' | 'lastLoginAt' | 'pushEnabled' | 'createdAt' | 'updatedAt'> & {
  emailNormalized: string;
  authUid?: string | null;
  linkedAt?: number | null;
  lastLoginAt?: number | null;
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
    resetPending: Boolean(data.resetUid),
    linked: typeof data.authUid === 'string' && data.authUid.length > 0,
    ...(typeof data.authUid==='string'&&data.authUid&&validLoginTime(data.lastLoginAt)?{lastLoginAt:data.lastLoginAt}:{}),
    createdAt: Number(data.createdAt || 0),
    updatedAt: Number(data.updatedAt || 0),
  };
}

export async function listPlayers() {
  const {db}=services();
  const snapshot=await db.collection('players').orderBy('surname').limit(500).get();
  return enrichPlayers(snapshot.docs);
}
async function enrichPlayers(docs:FirebaseFirestore.QueryDocumentSnapshot[]){
  const {db,auth}=services();
  const players=docs.map(doc=>toPlayer(doc.id,doc.data()));
  // Read only subscription identity fields, in bounded batches for linked rows.
  // No device endpoint/keys, writes, or recurring status polling. A failed batch stays unknown.
  const linked=docs.flatMap((doc,i)=>players[i].linked?[{uid:String(doc.get('authUid')),row:players[i]}]:[]);
  for(let offset=0;offset<linked.length;offset+=30){
    const chunk=linked.slice(offset,offset+30),targets=new Map(chunk.map(v=>[v.row.id,v.uid]));
    try{
      const devices=await db.collection('pushSubscriptions').where('playerId','in',[...targets.keys()]).select('playerId','uid','role').get();
      const enrolled=new Set(devices.docs.flatMap(device=>{
        const id=device.get('playerId');
        return device.get('role')==='player'&&targets.has(id)&&targets.get(id)===device.get('uid')?[id]:[];
      }));
      for(const {row} of chunk)row.pushEnabled=enrolled.has(row.id);
    }catch{/* Do not report a failed read as disabled. */}
  }
  // Older linked accounts have no recorded timestamp yet. Firebase Auth already
  // has it; batch only missing linked UIDs (100 per request), no backfill writes.
  const missing=docs.flatMap((doc,i)=>players[i].linked&&!players[i].lastLoginAt?[{uid:String(doc.get('authUid')),row:players[i]}]:[]);
  for(let offset=0;offset<missing.length;offset+=100){
    const chunk=missing.slice(offset,offset+100);
    try{
      const result=await auth.getUsers([...new Set(chunk.map(v=>v.uid))].map(uid=>({uid})));
      const users=new Map(result.users.map(user=>[user.uid,user]));
      for(const {uid,row} of chunk){const user=users.get(uid),time=authLoginTime(user?.metadata.lastSignInTime);if(time&&normalizedEmail(user?.email||'')===normalizedEmail(row.email))row.lastLoginAt=time}
    }catch{/* Registry stays available when Auth metadata cannot be read. */}
  }
  return players;
}

export type PlayerCursor={surname:string;id:string};
export type PlayerPage={players:PlayerRecord[];total:number;linked:number;next:PlayerCursor|null};
const PAGE_SIZE=24;
let directoryCache:{docs:FirebaseFirestore.QueryDocumentSnapshot[];until:number}|undefined;
export async function listPlayersPage(filter='All',query='',cursor:PlayerCursor|null=null):Promise<PlayerPage>{
  if(!['All','Linked','Not linked'].includes(filter)||typeof query!=='string'||query.length>260||cursor&&(typeof cursor.surname!=='string'||cursor.surname.length>60||!/^[-a-f0-9]{36}$/.test(cursor.id)))throw Error('Invalid player page');
  const {db}=services(),collection=db.collection('players'),ordered=collection.orderBy('surname').orderBy(FieldPath.documentId());
  let docs:FirebaseFirestore.QueryDocumentSnapshot[],total:number,linked:number;
  const term=query.trim().toLowerCase();
  if(filter==='All'&&!term){
    const [page,all,active]=await Promise.all([(cursor?ordered.startAfter(cursor.surname,cursor.id):ordered).select('firstName','surname','cellphone','email','authUid','resetUid','lastLoginAt','createdAt','updatedAt').limit(PAGE_SIZE+1).get(),ordered.count().get(),collection.where('authUid','>','').count().get()]);
    docs=page.docs;total=all.data().count;linked=active.data().count;
  }else{
    // Firestore cannot search arbitrary substrings across four legacy fields.
    // Keep complete semantics: scan projected directory only on explicit filter/search,
    // reuse briefly, then enrich only the visible page, never cap at 500.
    if(!directoryCache||directoryCache.until<=Date.now())directoryCache={docs:(await ordered.select('firstName','surname','cellphone','email','authUid','resetUid','lastLoginAt','createdAt','updatedAt').get()).docs,until:Date.now()+15000};
    const all=directoryCache.docs;total=all.length;linked=all.filter(d=>!!d.get('authUid')).length;
    const start=cursor?all.findIndex(d=>d.id===cursor.id&&d.get('surname')===cursor.surname)+1:0;
    docs=all.slice(start).filter(d=>(filter==='All'||!!d.get('authUid')===(filter==='Linked'))&&[d.get('firstName'),d.get('surname'),d.get('cellphone'),d.get('email')].join(' ').toLowerCase().includes(term)).slice(0,PAGE_SIZE+1);
  }
  const page=docs.slice(0,PAGE_SIZE),last=page.at(-1);
  return {players:await enrichPlayers(page),total,linked,next:docs.length>PAGE_SIZE&&last?{surname:String(last.get('surname')),id:last.id}:null};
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
    if (oldData?.resetUid) throw new Error('reset_in_progress');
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
      ...(!authUid||oldEmail!==input.emailNormalized?{lastLoginAt:null}:{}),
      updatedAt: now,
      ...(oldData ? {} : { createdAt: now, createdBy: actorUid }),
      updatedBy: actorUid,
    };
    transaction.set(playerRef, data, { merge: true });
    transaction.set(nextIndexRef, { playerId, updatedAt: now });
  });

  directoryCache=undefined;
  if (revokeUid) await auth.revokeRefreshTokens(revokeUid).catch(() => undefined);
  if(process.env.GUARDIANS_SERVER_CREDENTIAL){const {notifyLiveChange}=await import('./live-change');await notifyLiveChange(true)}
  return playerId;
}

export async function unlinkPlayer(id: string, expectedEmail: string) {
  const {db,auth} = services();
  const ref = db.collection('players').doc(id);
  const email = normalizedEmail(expectedEmail);
  if (!email) throw new Error('email_required');
  const snapshot = await ref.get();
  if (snapshot.get('emailNormalized') !== email) throw new Error('player_changed');
  const missing = (error: unknown) => (error as {code?:string})?.code === 'auth/user-not-found';
  // Older unlinks removed the Firestore mapping but retained the Firebase identity.
  const account = await auth.getUserByEmail(email).catch(error => {
    if (!missing(error)) throw error;
    return null;
  });
  const uid = snapshot.get('resetUid') || snapshot.get('authUid') || account?.uid;
  if (!uid) return;
  if (account && account.uid !== uid) throw new Error('identity_changed');
  const reverse = db.collection('playerAuthIndex').doc(authIndexId(uid));
  await db.runTransaction(async tx => {
    const [player, index, owner, admin] = await Promise.all([
      tx.get(ref), tx.get(db.collection('playerEmailIndex').doc(emailIndexId(email))),
      tx.get(reverse), tx.get(db.collection('admins').doc(uid)),
    ]);
    if (admin.exists || player.get('emailNormalized') !== email || index.get('playerId') !== id ||
        (player.get('authUid') && player.get('authUid') !== uid) ||
        (player.get('resetUid') && player.get('resetUid') !== uid) ||
        (owner.exists && owner.get('playerId') !== id)) throw new Error('identity_changed');
    if (owner.exists) tx.delete(reverse);
    tx.update(ref, {authUid:null, linkedAt:null, lastLoginAt:null, resetUid:uid, updatedAt:Date.now()});
  });
  directoryCache=undefined;
  // Keep the account blocked on failure. Retrying finishes the same reset.
  if (account) await auth.deleteUser(uid).catch(error => { if (!missing(error)) throw error; });
  await db.runTransaction(async tx => {
    const player = await tx.get(ref);
    if (player.get('resetUid') === uid) tx.update(ref, {resetUid:null});
  });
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
  directoryCache=undefined;
  if (revokeUid) await auth.revokeRefreshTokens(revokeUid).catch(() => undefined);
  if(process.env.GUARDIANS_SERVER_CREDENTIAL){const {notifyLiveChange}=await import('./live-change');await notifyLiveChange(true)}
}

export async function linkVerifiedPlayer(uid: string, email: string, verifiedAuthTime?:number,session?:{grant:MemberGrant;previousHash?:string}) {
  const { db, auth } = services();
  const emailValue = normalizedEmail(email);
  const identity = await auth.getUser(uid);
  if (!identity.emailVerified || normalizedEmail(identity.email || '') !== emailValue) throw new Error('verified_email_required');
  const knownAuthTime=authLoginTime(identity.metadata?.lastSignInTime);
  const lastLoginAt=session?session.grant.createdAt:validLoginTime(verifiedAuthTime)?Math.max(verifiedAuthTime,knownAuthTime??0):knownAuthTime??Date.now();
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
    if (player.get('resetUid')) throw new Error('reset_in_progress');
    const existingUid = player.get('authUid');
    if (typeof existingUid === 'string' && existingUid !== uid) throw new Error('player_already_linked');
    if (authIndex.exists && authIndex.get('playerId') !== playerId) throw new Error('account_already_linked');
    const sessions=session?registerMemberGrant(authIndex.get('sessions'),session.grant,session.previousHash,now):undefined;
    if (existingUid === uid && authIndex.exists){
      if(sessions)transaction.update(authRef,{sessions});
      const prior=player.get('lastLoginAt');
      if(!validLoginTime(prior)||lastLoginAt>prior)transaction.update(playerRef,{lastLoginAt});
      return;
    }
    transaction.set(authRef, { playerId, linkedAt: now, ...(sessions?{sessions}:{}) });
    transaction.update(playerRef, { authUid: uid, linkedAt: now, lastLoginAt, updatedAt: now });
  });
}
