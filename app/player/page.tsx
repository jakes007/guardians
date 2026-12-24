import {playerDashboardData} from './data';
import {Dashboard} from './dashboard';
import './player.css';
import {NotificationPrompt} from '../notification-prompt';
import {unreadNotifications} from '@/lib/notification-inbox';

export const dynamic='force-dynamic';
export const metadata={title:'Guardians | My dashboard',robots:{index:false,follow:false}};

export default async function Player(){
  const {pushOwner,data}=await playerDashboardData();
  const unread=await unreadNotifications(pushOwner).catch(()=>0);
  return <><Dashboard data={data} initialUnread={unread}/><NotificationPrompt role="player" owner={pushOwner}/></>;
}
