'use client';
import {useEffect,useState,useRef,use} from 'react';
import {liveRound,join,changeMatch} from '../../admin/fixtures/actions';
import {Tables,Score} from '../../admin/fixtures/table';
import type {Match} from '@/lib/fixtures';
import '../../admin/dashboard.css';
import '../../admin/fixtures/fixtures.css';
export default function Board({params}:{params:Promise<{eventId:string}>}){
  const {eventId:id}=use(params);
  const [data,set]=useState<Awaited<ReturnType<typeof liveRound>>>(null),[board,choose]=useState(1),[message,say]=useState(''),[match,pick]=useState<Match>();
  const modal=useRef<HTMLDialogElement>(null),latest=useRef(0);
  async function refresh(){
    const request=++latest.current;
    try{
      const next=await liveRound(id);
      if(request!==latest.current)return;
      set(next);pick(old=>old&&next?.claims[old.key]?.mine?old:undefined);
    }catch{say('Connection interrupted. Retry shortly.')}
  }
  useEffect(()=>{void refresh();const t=setInterval(()=>{if(!document.hidden)void refresh()},6000);return()=>clearInterval(t)},[id]);
  useEffect(()=>{if(match)modal.current?.showModal();else modal.current?.close()},[match]);
  return <div className="guardian-admin fx board-page">
    {message&&<p role="status">{message}</p>}
    {!data?<form className="glass" onSubmit={async e=>{
      e.preventDefault();
      try{if(await join(id,board,String(new FormData(e.currentTarget).get('password')))){say('');await refresh()}else say('Check the password, board and live round.')}catch{say('Board unavailable.')}
    }}>
      <h1>Join board</h1><div className="checks">{[1,2,3].map(v=><button type="button" key={v} aria-pressed={board===v} onClick={()=>choose(v)}>Board {v}</button>)}</div>
      <label>Event password<input name="password" type="password"/></label><button className="orange">Join event</button>
    </form>:<>
      <h1>{data.name} | Board {data.board}</h1>
      <Tables r={data.r} s={data} names={data.names} pick={async m=>{
        say('');if(data.results[m.key])return;
        try{
          if(data.claims[m.key]?.mine||await changeMatch(id,data.index,m.key,'claim',false)){await refresh();pick(m)}
          else say('This board, match or player is already in use.');
        }catch{say('Unable to open fixture.')}
      }}/>
      <dialog ref={modal} onCancel={e=>e.preventDefault()}><div>
        <h2>Match result</h2>
        {match&&<Score r={data.r} m={match} names={data.names} s={data} run={async(action,score)=>{
          if(!await changeMatch(id,data.index,match.key,action,false,score))return false;
          pick(undefined);await refresh();return true;
        }}/>}
      </div></dialog>
    </>}
  </div>
}
