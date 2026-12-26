'use client';

import {useRef,useState} from 'react';
import {CalendarDays,CheckCheck,ChevronRight,Mail,Send,Smartphone,Users,Wallet,X} from 'lucide-react';
import {noticeDeviceAlert,type Recipient,type Source} from '@/lib/notice-policy';
import {publish,receipts,sentHistory,sources} from './actions';

const modes=['Custom','Fixture','Player statement','Club statement'] as const;
type Mode=typeof modes[number];
type History=Awaited<ReturnType<typeof sentHistory>>;
type Option=Awaited<ReturnType<typeof sources>>[number];
const stamp=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Johannesburg'});

export default function Composer({players,unlinked}:{players:Recipient[];unlinked:string[]}){
  const [sent,showSent]=useState(false),[history,setHistory]=useState<History>();
  const [mode,setMode]=useState<Mode>('Custom'),[chosen,choose]=useState<string[]>([]),[filter,search]=useState('');
  const [options,setOptions]=useState<Option[]>(),[source,setSource]=useState<Source>();
  const [title,setTitle]=useState(''),[message,setMessage]=useState(''),[push,setPush]=useState(false);
  const [busy,setBusy]=useState(''),[error,fail]=useState(''),[status,report]=useState('');
  const [detail,inspect]=useState<History[number]>(),[read,setRead]=useState<boolean[]>([]);
  const modal=useRef<HTMLDialogElement>(null),key=useRef(''),lock=useRef(false);
  const personal=mode==='Player statement',to=players.filter(p=>chosen.includes(p.id));
  const deviceAlert=noticeDeviceAlert({key:"preview",title,message,source});
  const kind=personal?'player':mode==='Fixture'?'fixture':'club';
  function reset(){setSource(undefined);setOptions(undefined);setTitle('');setMessage('');key.current='';fail('');report('')}
  async function run(label:string,fn:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(label);fail('');
    try{await fn()}catch{fail(label==='Sending'?'Delivery unconfirmed. Retry this exact message or check Sent.':'Unable to load. Please retry.')}
    finally{setBusy('');lock.current=false}
  }
  function selectMode(value:Mode){
    if(value===mode)return;
    reset();setMode(value);choose([]);search('');
    if(value==='Fixture'||value==='Club statement')void run('Loading',async()=>setOptions(await sources(value==='Fixture'?'fixture':'club')));
  }
  function pick(id:string){
    key.current='';
    if(personal){
      reset();choose([id]);void run('Loading',async()=>setOptions(await sources('player',id)));
    }else choose(old=>old.includes(id)?old.filter(v=>v!==id):[...old,id]);
  }
  function preview(){
    if(!key.current)key.current=crypto.randomUUID();
    inspect(undefined);fail('');report('');modal.current?.showModal();
  }
  function send(){
    void run('Sending',async()=>{
      const result=await publish({key:key.current,title,message,push,to:to.map(({id,link})=>({id,link})),...(source?{source}:{})});
      if(result==='limited'||result==='changed'){
        fail(result==='limited'?'Please wait before sending again.':'The selection has changed. Refresh and review the recipients.');
        return;
      }
      modal.current?.close();reset();choose([]);search('');setMode('Custom');setPush(false);setHistory(undefined);
      report(result==='already'?'Already delivered. No duplicate sent.':'Delivered to '+to.length+' inbox'+(to.length===1?'':'es')+'.'+(typeof result==='number'?' Device alerts accepted: '+result+'.':result==='unknown'?' Device alerts unconfirmed.':''));
    });
  }
  function loadHistory(){
    showSent(true);report('');fail('');
    void run('Loading',async()=>setHistory(await sentHistory()));
  }
  function showReads(row:History[number]){
    void run('Checking',async()=>{
      setRead(await receipts(row.key));inspect(row);modal.current?.showModal();
    });
  }
  return <section className="dispatch">
    <h1>Notifications</h1>
    <div className="dispatch-tabs">
      <button aria-pressed={!sent} disabled={!!busy} onClick={()=>{showSent(false);fail('')}}><Send/>Compose</button>
      <button aria-pressed={sent} disabled={!!busy} onClick={loadHistory}><CheckCheck/>Sent</button>
    </div>
    {status&&<p role="status">{status}</p>}
    {error&&<p role="alert">{error}</p>}
    {sent?<section className="glass">
      <div className="line"><h2>Recent sends</h2><button disabled={!!busy} onClick={loadHistory}>{busy||'Refresh'}</button></div>
      {!history&&busy?<div className="skeleton"/>:history?.length===0?<p>No notifications sent yet.</p>:history?.map(row=>
        <button className="dispatch-row" key={row.key} disabled={!!busy} onClick={()=>showReads(row)}>
          <Mail/><span>{row.title}<small>{stamp.format(row.createdAt)} | {row.names.length} recipients</small></span><ChevronRight/>
        </button>)}
    </section>:<fieldset disabled={!!busy} className="dispatch-grid">
      <section className="glass dispatch-type">{modes.map((m,i)=>{
        const Icon=[Mail,CalendarDays,Wallet,Users][i];
        return <button key={m} aria-pressed={mode===m} onClick={()=>selectMode(m)}><Icon/>{m}</button>;
      })}</section>
      <section className="glass recipients">
        <div className="line"><h2>Recipients</h2><strong>{chosen.length} / {players.length}</strong></div>
        {!personal&&<div className="line"><button disabled={!players.length} onClick={()=>{choose(players.map(p=>p.id));search('');key.current=''}}>All linked players</button><button onClick={()=>{choose([]);key.current=''}}>Clear</button></div>}
        <input aria-label="Search players" placeholder="Search players" value={filter} onChange={e=>search(e.target.value)}/>
        <div className="dispatch-scroll">{players.filter(p=>p.name.toLowerCase().includes(filter.trim().toLowerCase())).map(p=>
          <button className="dispatch-row" key={p.id} aria-pressed={chosen.includes(p.id)} onClick={()=>pick(p.id)}>
            <span>{p.name}</span>{chosen.includes(p.id)&&<CheckCheck/>}
          </button>)}</div>
        {!players.length&&<p>No linked players yet.</p>}
        {!!unlinked.length&&<details><summary>Not linked | {unlinked.length}</summary><p>These players need to link their accounts before they can receive messages.</p>{unlinked.map((name,i)=><p key={i}>{name}</p>)}</details>}
      </section>
      <section className="glass dispatch-copy">
        <h2>{mode==='Custom'?'Message':mode}</h2>
        {mode!=='Custom'&&(personal&&!to.length?<p>Choose one player to see their recent transactions.</p>:busy==='Loading'?<div className="skeleton"/>:
          !options?.length?<p>No matching entries found in recent records.</p>:<div className="dispatch-scroll">{options.map(o=>
            <button className="dispatch-row" key={o.id} aria-pressed={source?.id===o.id} onClick={()=>{
              setSource({id:o.id,kind,...(personal?{player:chosen[0]}:{})});setTitle(o.title.slice(0,120));setMessage(o.message);key.current='';
            }}><span>{o.label}<small>{o.detail}</small></span><ChevronRight/></button>)}</div>)}
        <label>Title<input value={title} maxLength={120} placeholder="Practice night" onChange={e=>{setTitle(e.target.value);key.current=''}}/></label>
        <label>Message<textarea value={message} maxLength={1000} placeholder="Write your update…" onChange={e=>{setMessage(e.target.value);key.current=''}}/></label>
        <div className="line"><span>Player inbox</span><small>{message.length} / 1000</small></div>
        <button role="switch" aria-checked={push} className="dispatch-row" onClick={()=>{setPush(!push);key.current=''}}><Smartphone/><span>Also send device alert<small>{source?.kind==='player'||source?.kind==='club'?'Discreet alert on enabled devices':'Message preview on enabled devices'}</small></span><i/></button>
        <button className="orange" disabled={!to.length||to.length>150||!title.trim()||!message.trim()||(mode!=='Custom'&&!source)} onClick={preview}>Review notification <ChevronRight/></button>
        {to.length>150&&<p>Choose up to 150 players per send.</p>}
      </section>
    </fieldset>}
    <dialog ref={modal} className="panel-dialog" onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>inspect(undefined)}>
      <div><div className="line"><h2>{detail?'Read status':'Review notification'}</h2><button aria-label="Close" disabled={!!busy} onClick={()=>modal.current?.close()}><X/></button></div>
        <strong>{detail?.title??title}</strong><p className="dispatch-body">{detail?.message??message}</p>
        {detail?<><strong>{read.filter(Boolean).length} of {read.length} marked read</strong>
          {detail.push&&<small>{detail.accepted===null?'Device alerts unconfirmed':detail.accepted+' device alerts accepted'}</small>}
          {detail.names.map((name,i)=><div className="line" key={i}><span>{name}</span><small data-read={read[i]}>{read[i]?'Read':'Unread'}</small></div>)}
          <button disabled={!!busy} onClick={()=>showReads(detail)}>{busy||'Refresh read status'}</button></>:
        <><strong>{to.length===1?'Private message':to.length+' individual inboxes'}</strong>
          <p>{to.map(p=>p.name).join(', ')}</p>
          {push&&<p>Device alert | {deviceAlert.title}<br/>{deviceAlert.body}</p>}
          {error&&<p role="alert">{error}</p>}
          <button className="orange" disabled={!!busy} onClick={send}><Send/>{busy?'Sending…':'Send now'}</button>
          <button disabled={!!busy} onClick={()=>modal.current?.close()}>Back to edit</button></>}
      </div>
    </dialog>
  </section>;
}
