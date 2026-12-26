import {playerDashboardData} from './data';
import {Dashboard} from './dashboard';
import './player.css';
import {NotificationPrompt} from '../notification-prompt';
import {unreadNotifications} from '@/lib/notification-inbox';
import {notificationRequested} from '@/lib/notification-navigation';

export const dynamic='force-dynamic';
export const metadata={title:'Guardians | My dashboard',robots:{index:false,follow:false}};

export default async function Player({searchParams}:{searchParams:Promise<{notification?:string|string[]}>}){
  const openInbox=notificationRequested((await searchParams).notification);
  const {pushOwner,data}=await playerDashboardData(openInbox);
  const unread=await unreadNotifications(pushOwner).catch(()=>0);
  return <><Dashboard data={data} initialUnread={unread} openInbox={openInbox} pushOwner={pushOwner}/><NotificationPrompt role="player" owner={pushOwner} deferPrompt={openInbox}/></>;
}
