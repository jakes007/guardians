'use client';

import {useRef,useState} from 'react';
import {CalendarDays,CheckCheck,ChevronRight,ArrowRight,Check,FileUser,Send,ShieldCheck,Users,X} from 'lucide-react';
import {noticeDeviceAlert,type Recipient,type Source} from '@/lib/notice-policy';
import {publish,receipts,sentHistory,sources} from './actions';

const modes=['Custom','Fixture','Player statement','Club statement'] as const;
type Mode=typeof modes[number];
type History=Awaited<ReturnType<typeof sentHistory>>;
type Option=Awaited<ReturnType<typeof sources>>[number];
const stamp=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Johannesburg'});

export default function Composer({players,unlinked,recent}:{players:Recipient[];unlinked:string[];recent?:History[number]}){
  const [latest,setLatest]=useState<History[number]|undefined>(recent);
  const picker=useRef<HTMLDialogElement>(null);
  const [selection,setSelection]=useState<string[]>([]);
  const [sent,showSent]=useState(false),[history,setHistory]=useState<History>();
  const [mode,setMode]=useState<Mode>('Custom'),[chosen,choose]=useState<string[]>([]),[filter,search]=useState('');
  const [options,setOptions]=useState<Option[]>(),[source,setSource]=useState<Source>();
  const [title,setTitle]=useState(''),[message,setMessage]=useState(''),[push,setPush]=useState(false);
  const [busy,setBusy]=useState(''),[error,fail]=useState(''),[status,report]=useState('');
  const [readCounts,setReadCounts]=useState<Record<string,number>>({});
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
  function openPicker(){
    setSelection(chosen);search('');picker.current?.showModal();
  }
  function applySelection(){
    picker.current?.close();
    if(selection===chosen)return;
    key.current='';choose(selection);
    if(personal&&selection[0]!==chosen[0]){
      reset();
      if(selection.length)void run('Loading',async()=>setOptions(await sources('player',selection[0])));
    }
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
      const deliveredKey=key.current;modal.current?.close();reset();choose([]);search('');setMode('Custom');setPush(false);setHistory(undefined);
      setLatest({key:deliveredKey,title,message,names:to.map(p=>p.name),createdAt:Date.now(),push,accepted:typeof result==='number'?result:null});
      report(result==='already'?'Already delivered. No duplicate sent.':'Delivered to '+to.length+' inbox'+(to.length===1?'':'es')+'.'+(typeof result==='number'?' Device alerts accepted: '+result+'.':result==='unknown'?' Device alerts unconfirmed.':''));
    });
  }
  function loadHistory(){
    showSent(true);report('');fail('');
    void run('Loading',async()=>{const rows=await sentHistory();setHistory(rows);setLatest(rows[0])});
  }
  function showReads(row:History[number]){
    void run('Checking',async()=>{
      const statuses=await receipts(row.key);
      setReadCounts(previous=>({...previous,[row.key]:statuses.filter(Boolean).length}));
      setRead(statuses);inspect(row);
      if(!modal.current?.open)modal.current?.showModal();
    });
  }
  const matches=players.filter(p=>p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  function historyRow(row:History[number]){
    return <button className="dispatch-row dispatch-log" key={row.key} disabled={!!busy} onClick={()=>showReads(row)}>
      <Send/><span>{row.title}<small>{stamp.format(row.createdAt)} | {row.names.length} {row.names.length===1?'recipient':'recipients'}</small></span>
      <span className="dispatch-read"><CheckCheck/>{readCounts[row.key]===undefined?'Read status':readCounts[row.key]+' of '+row.names.length+' read'}</span><ChevronRight/>
    </button>
  }
  return <section className="dispatch">
    <div className="dispatch-hero">
      <img src="/brand/notification-bell.svg" alt=""/>
      <h2>{sent?'Sent messages':'New message'}</h2>
      <div className="dispatch-tabs">
        <button aria-pressed={!sent} disabled={!!busy} onClick={()=>{showSent(false);fail('')}}><Send/>Compose</button>
        <button aria-pressed={sent} disabled={!!busy} onClick={loadHistory}><CheckCheck/>Sent</button>
      </div>
    </div>
    {busy==='Checking'&&!detail&&<p role="status">Checking read status…</p>}
    {status&&<p role="status">{status}</p>}
    {error&&<p role="alert">{error}</p>}
    {sent?<section className="glass">
      <div className="line"><h2>Recently sent</h2><button className="dispatch-link" disabled={!!busy} onClick={loadHistory}>{busy||'Refresh'}</button></div>
      {!history&&busy?<div className="skeleton"/>:history?.length===0?<p>No notifications sent yet.</p>:history?.map(historyRow)}
    </section>:<fieldset disabled={!!busy} className="dispatch-grid">
      <section className="glass dispatch-type">{modes.map((m,i)=>{
        const Icon=[Send,CalendarDays,FileUser,ShieldCheck][i];
        return <button key={m} aria-pressed={mode===m} onClick={()=>selectMode(m)}><Icon/>{m}</button>;
      })}</section>
      <section className="glass dispatch-copy">
        <div className="line"><h2>Recipients</h2><button className="dispatch-link" onClick={openPicker}>Edit <ChevronRight/></button></div>
        <button className="dispatch-row dispatch-audience" onClick={openPicker}>
          <Users/><span>{!to.length?personal?'Choose a player':'Choose recipients':to.length===1?to[0].name:to.length===players.length?'All linked players':'Selected players'}</span>
          <small>{to.length} selected</small><ChevronRight/>
        </button>
        {mode!=='Custom'&&(personal&&!to.length?<p>Choose one player to see their recent transactions.</p>:busy==='Loading'?<div className="skeleton"/>:
          !options?.length?<p>No matching entries found in recent records.</p>:<div className="dispatch-scroll">{options.map(o=>
            <button className="dispatch-row" key={o.id} aria-pressed={source?.id===o.id} onClick={()=>{
              setSource({id:o.id,kind,...(personal?{player:chosen[0]}:{})});setTitle(o.title.slice(0,120));setMessage(o.message);key.current='';
            }}><span>{o.label}<small>{o.detail}</small></span><ChevronRight/></button>)}</div>)}
        <label>Title<input value={title} maxLength={120} placeholder="Practice night" onChange={e=>{setTitle(e.target.value);key.current=''}}/></label>
        <label>Message<textarea value={message} maxLength={1000} placeholder="Write your update…" onChange={e=>{setMessage(e.target.value);key.current=''}}/></label>
        <div className="dispatch-channels">
          <span><Check/>Player inbox</span>
          <button role="switch" aria-checked={push} onClick={()=>{setPush(!push);key.current=''}}>Device alert<i/></button>
        </div>
        <button className="orange" disabled={!to.length||to.length>150||!title.trim()||!message.trim()||(mode!=='Custom'&&!source)} onClick={preview}>Review notification <ArrowRight/></button>
        {to.length>150&&<p>Choose up to 150 players per send.</p>}
      </section>
      <section className="glass dispatch-recent">
        <div className="line"><h2>Recently sent</h2><button className="dispatch-link" onClick={loadHistory}>View all <ArrowRight/></button></div>
        {latest?historyRow(latest):<p>No recent notifications.</p>}
      </section>
    </fieldset>}
    <dialog ref={picker} className="panel-dialog" aria-label="Choose recipients" onClick={e=>{if(e.target===e.currentTarget)picker.current?.close()}}>
      <div>
        <div className="line"><h2>Recipients</h2><button aria-label="Close" onClick={()=>picker.current?.close()}><X/></button></div>
        {!personal&&<div className="line"><button disabled={!players.length} onClick={()=>{setSelection(players.map(p=>p.id));search('')}}>All linked players</button><button onClick={()=>setSelection([])}>Clear</button></div>}
        <input aria-label="Search players" placeholder="Search players" value={filter} onChange={e=>search(e.target.value)}/>
        <div className="dispatch-scroll">{matches.map(p=>
          <button className="dispatch-row" key={p.id} aria-pressed={selection.includes(p.id)} onClick={()=>setSelection(old=>personal?[p.id]:old.includes(p.id)?old.filter(v=>v!==p.id):[...old,p.id])}>
            <span>{p.name}</span>{selection.includes(p.id)&&<Check/>}
          </button>)}</div>
        {!matches.length&&<p>{players.length?'No matching players.':'No linked players yet.'}</p>}
        {!!unlinked.length&&<details><summary>Not linked | {unlinked.length}</summary>{unlinked.map((name,i)=><p key={i}>{name}</p>)}</details>}
        <button className="orange" onClick={applySelection}>Done | {selection.length} selected</button>
      </div>
    </dialog>
    <dialog ref={modal} className="panel-dialog" aria-label={detail?'Read status':'Review notification'} onCancel={e=>{if(busy)e.preventDefault()}} onClose={()=>inspect(undefined)}>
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
