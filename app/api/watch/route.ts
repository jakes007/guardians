import {spectatorFeed} from '@/lib/live-boards';
import {issueViewerTicket} from '@/lib/viewer-presence-policy';
import {viewerDatabaseUrl,viewerKey} from '@/lib/viewer-presence';

export const dynamic='force-dynamic';

export async function GET(){
  const feed=await spectatorFeed();
  const ticket=feed.length&&viewerDatabaseUrl()?issueViewerTicket(['overview',...feed.flatMap(event=>event.boards.flatMap(board=>board.detail?[board.detail.id]:[]))],viewerKey()):null;
  return Response.json(feed,{headers:{
    ...(ticket?{'X-Guardians-Viewer-Ticket':ticket}:{}),
    'Cache-Control':'no-store',
    'Vercel-CDN-Cache-Control':'public, s-maxage=2'
  }});
}
