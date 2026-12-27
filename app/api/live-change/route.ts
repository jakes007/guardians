import {liveChangeVersions} from '@/lib/live-change';
export const dynamic='force-dynamic';
type PublicVersions={version:string;presenceVersion:string};
let cached:{value:PublicVersions;until:number}|undefined,pending:Promise<PublicVersions>|undefined;
export async function GET(){
  try{
    if(!cached||cached.until<=Date.now()){
      pending??=liveChangeVersions().then(({version,presenceVersion})=>{
        const value={version,presenceVersion};cached={value,until:Date.now()+1000};return value;
      }).finally(()=>{pending=undefined});
      await pending;
    }
    return Response.json(cached!.value,{headers:{'Cache-Control':'no-store','Vercel-CDN-Cache-Control':'public, s-maxage=1'}});
  }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}})}
}
