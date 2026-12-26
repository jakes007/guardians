import {liveChangeVersion} from '@/lib/live-change';
export const dynamic='force-dynamic';
let cached:{version:string;until:number}|undefined,pending:Promise<string>|undefined;
export async function GET(){
  try{
    if(!cached||cached.until<=Date.now()){
      pending??=liveChangeVersion().then(version=>{cached={version,until:Date.now()+1000};return version}).finally(()=>{pending=undefined});
      await pending;
    }
    return Response.json({version:cached!.version},{headers:{'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=1'}});
  }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
}
