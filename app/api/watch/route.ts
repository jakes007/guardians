import {spectatorFeed} from '@/lib/live-boards';

export const dynamic='force-dynamic';

export async function GET(){
  return Response.json(await spectatorFeed(),{headers:{
    'Cache-Control':'no-store',
    'Vercel-CDN-Cache-Control':'public, s-maxage=1'
  }});
}
