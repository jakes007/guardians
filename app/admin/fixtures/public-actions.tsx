'use client';
import Link from '@/app/page-link';
export function PublicActions({id,visible,busy,canPublish,change}:{id:string;visible:boolean;busy:boolean;canPublish:boolean;change:(visible:boolean)=>void}){
  return <>
    <button className="fixture-action" type="button" disabled={busy||!visible&&!canPublish} onClick={()=>change(!visible)}>{visible?'Remove from public schedule':'Publish to public schedule'}</button>
    {visible&&<Link href={'/board/'+id+'/fixtures'} className="fixture-action fixture-action-link" prefetch={false}>View public fixtures</Link>}
  </>;
}
