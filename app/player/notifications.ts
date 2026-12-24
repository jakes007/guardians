'use server';

import {currentPlayer} from '@/lib/guardians';
import {digest,sameOrigin} from '@/lib/admin-security';
import {listNotifications,readNotification,unreadNotifications} from '@/lib/notification-inbox';

async function owner(){
  const player=await currentPlayer();
  if(!player)throw Error('Sign in required');
  return digest('push:player:'+player.uid);
}

export async function playerUnread(){
  return unreadNotifications(await owner());
}

export async function playerNotifications(before?:number){
  if(before!==undefined&&(!Number.isSafeInteger(before)||before<1))throw Error('Invalid page');
  return listNotifications(await owner(),before);
}

export async function markPlayerNotification(seq:number|'all'){
  if(!await sameOrigin()||(seq!=='all'&&(!Number.isSafeInteger(seq)||seq<1)))throw Error('Invalid action');
  return readNotification(await owner(),seq);
}
