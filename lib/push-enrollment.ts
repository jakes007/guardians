import {createECDH} from 'node:crypto';

export function newPushKeys(){
  const pair=createECDH('prime256v1');pair.generateKeys();
  const secret=pair.getPrivateKey();
  return {publicKey:pair.getPublicKey().toString('base64url'),privateKey:Buffer.concat([Buffer.alloc(32-secret.length),secret]).toString('base64url')};
}

function key(value:unknown,size:number){
  return typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value)&&Buffer.from(value,'base64url').length===size;
}

export function parsePushSubscription(value:unknown){
  if(!value||typeof value!=='object')return null;
  const {endpoint,keys}=value as {endpoint?:unknown;keys?:{p256dh?:unknown;auth?:unknown}};
  if(typeof endpoint!=='string'||endpoint.length>2048||!key(keys?.p256dh,65)||!key(keys?.auth,16))return null;
  try{
    const url=new URL(endpoint);
    // Only known browser push services; never accept an arbitrary destination.
    const host=url.hostname;
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||
      !(/^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/.test(host)||
        host.endsWith('.web.push.apple.com')||host.endsWith('.notify.windows.com')))return null;
    if(Buffer.from(keys!.p256dh as string,'base64url')[0]!==4)return null;
    return {endpoint,keys:{p256dh:keys!.p256dh as string,auth:keys!.auth as string}};
  }catch{return null}
}
