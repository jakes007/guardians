'use client';
import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from '@/app/page-link';
import {ArrowDown,ArrowDownLeft,ArrowRight,ChevronLeft,ChevronRight,Coins,Users,Wine,Landmark,Plus,Search,X,CalendarDays,Check,RotateCw} from 'lucide-react';
import {accounts,allocation,clubDay,wineRoundingOptions,wineCustomPerMemberOption,wineEntryAmounts,editableLedgerDraft,type Entry,type Operation,type Draft} from '@/lib/ledger';
import {accountsData,postEntry,editEntry,deleteEntry,accountStatement} from './actions';
import {DialogSkeleton} from '@/app/modal-skeleton';
import {DateCalendar} from '../date-calendar';
import {capitalizeFinanceDescription} from '@/lib/finance-description';
import {TransactionRow,TransactionDetails,money,date} from './transaction-row';
import {WineSplitOptions} from './wine-rounding';
import {MemberBalanceSummary,MemberBalances} from './member-balances';
import {QuickFinanceContext,type QuickOperation} from './quick-finance-context';

const tabs=['subs','wine','bank'],titles=['Member subs','Wine bill','Finance'];
type Data=Awaited<ReturnType<typeof accountsData>>;
type QuickEntry={operation:QuickOperation;names:Record<string,string>;onClose:()=>void;onSaved:()=>void;origin:()=>DOMRect|undefined;onPresented:()=>void;onReturning:()=>void};
export default function Ledger({section,action,initial,quick}:{section:string;action?:string;initial?:Data;quick?:QuickEntry}){
  const source=useContext(QuickFinanceContext);
  const [data,set]=useState(initial),[period,month]=useState(initial?.period??''),[query,search]=useState(''),[page,setPage]=useState(0);
  const [loading,setLoading]=useState(false),[loadError,setLoadError]=useState('');
  const request=useRef(0),last=useRef(JSON.stringify([initial?.period??'','',0]));
  const [dateText,setDateText]=useState('');
  const [draft,change]=useState<Draft>(),[detail,inspect]=useState<Entry>(),[confirm,ask]=useState(false);
  const [busy,wait]=useState(false),[error,fail]=useState(''),[notice,say]=useState('');
  const dialog=useRef<HTMLDialogElement>(null),dateDialog=useRef<HTMLDialogElement>(null),entryMotion=useRef<Animation|null>(null),closingQuick=useRef(false);
  const [dateOpen,setDateOpen]=useState(false);
  useEffect(()=>{if(dateOpen){dateDialog.current?.showModal()}else{dateDialog.current?.close()}},[dateOpen]);
  const index=tabs.indexOf(section),bank=index===2,wine=index===1,subs=index===0;
  const [activityExpanded,setActivityExpanded]=useState(false);
  const [member,view]=useState(''),[account,select]=useState('');
  const [report,setReport]=useState<Awaited<ReturnType<typeof accountStatement>>>();
  const [,setReportLoading]=useState(false);
  const selectedReport=useRef(0);
  useEffect(()=>{
    const token=++selectedReport.current;setReport(undefined);
    if(!member){setReportLoading(false);return}
    setReportLoading(true);
    accountStatement(member,account,period).then(v=>{if(token===selectedReport.current)setReport(v)}).catch(()=>{if(token===selectedReport.current)fail('Could not load the statement. Close and try again.')}).finally(()=>{if(token===selectedReport.current)setReportLoading(false)});
    return ()=>{selectedReport.current++};
  },[member,account,period]);
  async function refresh(){
    if(quick)return;
    const token=++request.current;setLoading(true);setLoadError('');
    try{const value=await accountsData(section,period,query,page);if(token===request.current)set(value)}catch{if(token===request.current)setLoadError('Could not refresh records. Try again.')}finally{if(token===request.current)setLoading(false)}
  }
  useEffect(()=>{
    if(!source||quick||!data)return;
    const registration={names:data.names,refresh};source.current=registration;
    return ()=>{if(source.current===registration)source.current=null};
  });
  useEffect(()=>{
    if(quick)return;
    const key=JSON.stringify([period,query,page]);if(key===last.current)return;
    last.current=key;++request.current;setLoading(true);
    const timer=setTimeout(()=>void refresh(),query?300:0);
    return ()=>{clearTimeout(timer);++request.current};
  },[period,query,page,section]);
  function showStatement(id:string){
    select(bank?'':accounts[index]);view(id);ask(false);fail('');
    if(dialog.current)dialog.current.scrollTop=0;
  }
  const editing=!!detail&&!!draft;
  const names=data?.names??quick?.names??{};
  const editNames=editing?{...detail.names,...names}:names;
  const people=Object.keys(editNames).sort((a,b)=>editNames[a].localeCompare(editNames[b]));
  function beginEdit(row:Entry){
    const next=editableLedgerDraft(row);if(!next||busy)return;
    fail('');ask(false);setDateText(row.day.split('-').reverse().join('/'));change(next);
    if(dialog.current)dialog.current.scrollTop=0;
  }
  function open(kind:Operation){
    fail('');say('');
    setDateText(clubDay(Date.now()).split('-').reverse().join('/'));
    change({id:crypto.randomUUID(),credit:false,kind,category:bank&&kind==='Opening balance'?'Bank':bank&&kind==='Payment'?'Member subs':accounts[index],note:'',day:clubDay(Date.now()),amount:'',players:[],paidByClub:false,...(kind==='Wine split'?{wineRounding:'original' as const}:{})});
  }
  useEffect(()=>{
    if(quick){open(quick.operation);return}
    if(location.search&&(action==='payment'||action==='expense')){
      open(action==='payment'?'Payment':'Expense');
      const url=new URL(location.href);url.searchParams.delete('action');history.replaceState(history.state,'',url.pathname+url.search);
    }
  },[action,quick?.operation]);
  useLayoutEffect(()=>{
    if(draft||detail||member){
      const el=dialog.current;
      if(el&&!el.open){
        // The old sheet remains in place until the real form has measured its final bounds.
        const origin=quick?.origin();el.showModal();
        if(quick){
          const target=el.getBoundingClientRect();
          if(origin&&origin.width>0&&origin.height>0&&target.width>0&&target.height>0&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
            const transform='translate('+(origin.left-target.left)+'px,'+(origin.top-target.top)+'px) scale('+(origin.width/target.width)+','+(origin.height/target.height)+')';
            entryMotion.current=el.animate([{transform,opacity:.18},{transform:'translate(0px,0px) scale(1)',opacity:1}],{duration:340,easing:'cubic-bezier(.22,.75,.22,1)',fill:'both'});
          }
          quick.onPresented();
        }
      }
    }else dialog.current?.close();
  },[!!draft,!!detail,!!member]);
  function close(){
    if(busy||closingQuick.current)return;
    if(quick){
      closingQuick.current=true;setDateOpen(false);quick.onReturning();
      const finish=()=>{dialog.current?.close();quick.onClose()};
      const animation=entryMotion.current;
      if(animation&&animation.playState!=='idle'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        animation.reverse();void animation.finished.then(finish,finish);
      }else finish();
      return;
    }
    setDateOpen(false);view('');change(undefined);inspect(undefined);fail('');ask(false);
  }
  function patch(value:Partial<Draft>){if(draft&&!busy&&!closingQuick.current){fail('');change({...draft,...value,...(draft.kind==='Wine split'&&('amount' in value||'players' in value||('wineCustomPerMember' in value&&draft.wineRounding==='custom-per-member'))?{wineRounding:'original' as const}:{})})}}
  const ready=data?.period===period&&data.query===query;
  const totals=bank?data?.bankTotals:null;
  const members=data?.members??[];
  const debt=members.reduce((s,p)=>s+Math.max(0,p.due),0);
  const matches=(s:string)=>s.toLowerCase().includes(query.trim().toLowerCase());
  const list=ready?data?.rows??[]:[];
  const filtered=ready?members.filter(p=>matches(p.name)):[];
  const additional=draft?.kind==='Additional charge';
  const split=draft&&allocation(additional?draft:{...draft,note:'preview'});
  const wineOptions=draft?.kind==='Wine split'?wineRoundingOptions(draft.amount,draft.players.length):null;
  const customWine=draft?.kind==='Wine split'?wineCustomPerMemberOption(draft.amount,draft.players.length,draft.wineCustomPerMember):null;
  const opening=draft?.kind==='Opening balance';
  const single=opening||draft?.kind==='Payment';
  const needsPlayer=draft&&((opening&&draft.category!=='Bank')||draft.kind==='Wine split'||draft.kind==='Subscription'||draft.kind==='Additional charge'||draft.kind==='Payment');
  async function save(){
    if(busy||closingQuick.current)return;
    if(!editing&&opening&&!bank&&data?.openingMembers[draft.players[0]]){
      fail('This player already has an opening balance. Delete the existing entry before replacing it.');return;
    }
    if(draft?.kind==='Wine split'&&!draft.wineRounding){fail('Choose an amount option before splitting the bill.');return}
    if(draft&&!allocation(draft)){fail(draft.category==='Bank'?'Enter a valid date and positive amount.':(draft.category==='Other'||additional)?'Enter a description, date, positive amount and select members where required.':'Check date, amount and player selection.');return}
    wait(true);fail('');say('');
    try{
      const normalized=draft&&(draft.category==='Other'||additional)?{...draft,note:capitalizeFinanceDescription(draft.note)}:draft;
      const ok=normalized?detail?await editEntry(normalized,detail.created,detail.revision??0):await postEntry(normalized):detail&&await deleteEntry(detail.id,detail.created,detail.revision??0);
      if(!ok){fail(editing?'Could not save changes. Refresh to check whether this entry was changed, or review the details.':bank&&opening?'Refresh the ledger to check for an existing bank opening balance.':'Check the entry and selected members.');return}
      if(quick){dialog.current?.close();quick.onSaved();return}
      close();say(editing?'Entry updated':draft?'Entry recorded':'Entry deleted');
      await refresh();
    }catch{fail('Could not confirm the entry. Retry or refresh to check the ledger.')}
    finally{wait(false)}
  }
  const shift=(step:number)=>{
    const [y,m]=(period||clubDay(Date.now())).split('-').map(Number);
    setPage(0);month(new Date(Date.UTC(y,m-1+step,1)).toISOString().slice(0,7));
  };
  const create=bank?'Expense':wine?'Wine split':'Subscription';
  return <div className={quick?"ledger quick-entry":subs?"ledger subs-ledger":"ledger"}>
    {!quick&&data&&<>
    {!subs&&<div className="book-title"><h1>{titles[index]}</h1></div>}
    <nav className="finance-destinations" aria-label="Finance sections">{tabs.map((s,i)=>{const Icon=[Users,Wine,Landmark][i];return <Link href={'/admin/finance/'+s+(period?'?month='+period:'?month=all')} prefetch={false} aria-label={i===2?'Bank transactions':titles[i]} aria-current={s===section?'page':undefined} key={s}><Icon aria-hidden="true"/><span>{i===2?<><span className="finance-bank-long">Bank transactions</span><span className="finance-bank-short">Bank</span></>:titles[i]}</span></Link>})}</nav>
    <section className="ledger-summary-region" aria-label="Financial summary">
      {!subs&&<div className="ledger-summary-heading"><h2>{bank?'Balance':'Wine bill summary'}</h2><span>{period?new Date(period+'-01T12:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):'All dates'}</span></div>}
    {!bank&&!wine?<MemberBalanceSummary members={members} ready={data?.period===period} loading={false}/>:<div aria-busy={loading} className={bank?'book-summary bank-summary':'book-summary'}>{(bank?[period?'Closing balance':'Ledger balance','Opening balance','Money in','Money out']:['Charged','Paid','Outstanding']).map((label,i)=>
      <div key={label} data-tone={bank?['balance','opening','income','expense'][i]:undefined}><span>{label}</span><strong>{ready?money((totals??[members.reduce((s,p)=>s+p.charged,0),members.reduce((s,p)=>s+p.paid,0),debt])[bank?[3,0,1,2][i]:i]):'-'}</strong></div>)}</div>}
    </section>
    <div className="book-actions" data-section={section} aria-label="Finance actions">
      <button className="bank-payment" onClick={()=>open('Payment')}>{subs?<ArrowDown/>:<ArrowDownLeft/>}Record payment</button>
      <button className={bank?"bank-expense":"orange"} onClick={()=>open(create)}><Plus/>{bank?'Add expense':wine?'Split bill':'Charge subs'}</button>
      {!bank&&!wine&&<button className="additional-charge-button" aria-label="Additional charge" onClick={()=>open('Additional charge')}><Plus/><span className="additional-label-wide">Additional charge</span><span className="additional-label-compact">Add charge</span></button>}
    </div>
    {!subs&&<div className="book-filter"><div>
      <button aria-label="Previous month" onClick={()=>shift(-1)}><ChevronLeft/></button>
      <button aria-label={period?"Show all dates":"Show current month"} onClick={()=>{setPage(0);month(period?'':clubDay(Date.now()).slice(0,7))}}>{period?new Date(period+'-01T12:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):'All dates'}{period&&<X aria-hidden='true'/>}</button>
      <button aria-label="Next month" onClick={()=>shift(1)}><ChevronRight/></button>

    </div><label><Search/><input aria-label="Search records" placeholder="Search records" value={query} maxLength={240} onChange={e=>{setPage(0);search(e.target.value)}}/></label>
    <button aria-label="Refresh records" disabled={busy||loading} onClick={()=>void refresh()}><RotateCw className={loading?'spin':''}/></button></div>}
    {notice&&<p role="status">{notice}</p>}
    {loadError&&<p role="alert">{loadError} <button onClick={()=>void refresh()}>Retry</button></p>}
    {loading&&<p role="status">Loading records…</p>}
    <div className={bank?'books bank':wine?'books':'books subs-books'}>
      {!bank&&!wine&&<MemberBalances members={members} ready={data?.period===period} onStatement={showStatement}/>}
      {wine&&<article className="glass"><h2>Member balances</h2>
        {!filtered.length?<p>{ready?'No members found':'Loading member balances.'}</p>:<div className="book-table"><table><thead><tr><th>Player</th><th>Opening</th><th>Charged</th><th>Paid</th><th>Due</th></tr></thead>
          <tbody>{filtered.map(p=><tr key={p.id}><th><button onClick={()=>showStatement(p.id)}>{p.name}</button></th>
            <td>{money(p.opening)}</td><td>{money(p.charged)}</td><td>{money(p.paid)}</td><td className={p.due>0?'due':'paid'}>{p.due<0?'Credit ':''}{money(Math.abs(p.due))}</td></tr>)}</tbody></table></div>}
      </article>}
      <article className={'glass'+(subs?' subs-recent':'')}>{subs?<div className="subs-recent-heading"><h2>Recent activity</h2><button type="button" className="subs-view-all" aria-expanded={activityExpanded} onClick={()=>{setActivityExpanded(v=>!v);if(activityExpanded){setPage(0);search('')}}}>{activityExpanded?'Show less':'View all'}<ArrowRight aria-hidden="true"/></button></div>:<h2>{bank?'Transactions':'Activity'}</h2>}
        {subs&&activityExpanded&&<div className="subs-activity-filter"><label><Search aria-hidden="true"/><input aria-label="Search records" placeholder="Search records" value={query} maxLength={240} onChange={e=>{setPage(0);search(e.target.value)}}/>{query&&<button type="button" aria-label="Clear record search" onClick={()=>{setPage(0);search('')}}><X/></button>}</label><button type="button" aria-label="Refresh records" disabled={busy||loading} onClick={()=>void refresh()}><RotateCw className={loading?'spin':''}/></button></div>}
        {!list.length&&!loading&&ready&&<p>No entries found</p>}
        {(subs&&!activityExpanded?list.slice(0,1):list).map(r=><TransactionRow key={r.id} row={r} bank={bank} wine={wine} onInspect={inspect}/>)}
        {(!subs||activityExpanded)&&data.total>data.size&&<div className="ledger-pages" aria-label="Transaction pages"><button disabled={loading||data.page===0} onClick={()=>setPage(data.page-1)} aria-label="Previous transaction page"><ChevronLeft/></button><span>{data.page*data.size+1}–{Math.min(data.total,(data.page+1)*data.size)} of {data.total}</span><button disabled={loading||(data.page+1)*data.size>=data.total} onClick={()=>setPage(data.page+1)} aria-label="Next transaction page"><ChevronRight/></button></div>}
      </article>
    </div>
    </>}
    <dialog ref={dialog} className={member?"statement":undefined} aria-label={member?"Player statement":editing?'Edit '+draft.kind.toLowerCase():draft?.kind||'Entry details'} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}><div>
      <div className="line"><h2>{member?'Player statement':editing?'Edit '+draft.kind.toLowerCase():draft?.kind||detail?.kind}</h2><button aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
      {draft&&<form noValidate onSubmit={e=>{e.preventDefault();void save()}}>
        {bank&&!opening&&!editing&&<div className="book-options entry-categories" role="group" aria-label="Transaction category">{accounts.map(a=><button type="button" key={a} aria-pressed={draft.category===a} onClick={()=>patch({category:a,players:[],note:''})}>{a}</button>)}</div>}
        {(draft.category==='Other'||additional)&&<label>Description (visible to members)<input placeholder={additional?'e.g. Khokis or oche fees':'Reference or description'} autoCapitalize="sentences" maxLength={100} value={draft.note} onChange={e=>patch({note:e.target.value})} onBlur={e=>patch({note:capitalizeFinanceDescription(e.currentTarget.value)})}/></label>}
        <div className="book-fields"><div className="day-field"><label>Date<input inputMode="numeric" placeholder="DD/MM/YYYY" value={dateText} onChange={e=>{
          const digits=e.target.value.replace(/\D/g,'').slice(0,8);
          setDateText([digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('/'));
          const day=digits.slice(4)+'-'+digits.slice(2,4)+'-'+digits.slice(0,2);
          patch({day:digits.length===8&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day)?day:''});
        }}/></label>
        <button type="button" className="calendar-pick" aria-label="Pick date" aria-haspopup="dialog" aria-expanded={dateOpen} disabled={busy} onClick={()=>setDateOpen(true)}><CalendarDays aria-hidden="true"/></button></div>
        <label>{(draft.kind==='Subscription'||additional)?'Per member':draft.kind==='Wine split'?'Supplier bill':'Amount'} (R)<input inputMode="decimal" placeholder="0.00" value={draft.amount} onChange={e=>patch({amount:e.target.value.replace(',','.')})}/></label></div>
        {opening&&<div className="book-options">{(draft.category==='Bank'?['In funds','Overdraft']:['Amount owed','Credit']).map((label,i)=><button key={label} type="button" aria-pressed={draft.credit===!!i} onClick={()=>patch({credit:!!i})}>{label}</button>)}</div>}
        {needsPlayer&&<>
          <div className="line"><strong>{opening?'Player':draft.kind==='Payment'?(draft.category==='Other'?'Paid by (optional)':'Paid by'):draft.kind==='Wine split'?'Drinking members':'Members'}{(draft.kind==='Wine split'||additional)&&<small className="wine-member-count" aria-live="polite">{draft.players.length} selected</small>}</strong>
          {!single&&<button type="button" onClick={()=>patch({players:draft.players.length===people.length?[]:people})}>{draft.players.length===people.length?'Clear':'Select all'}</button>}</div>
          <div className="book-people">{!people.length&&<Link href="/admin/players">Register players</Link>}{people.map(id=>{
            const checked=draft.players.includes(id);
            return <button type="button" key={id} aria-pressed={checked} disabled={busy||(editing&&opening)} onClick={()=>patch({players:single?(checked?[]:[id]):checked?draft.players.filter(v=>v!==id):[...draft.players,id]})}>
              <Check aria-hidden="true"/><span>{editNames[id]}</span>{checked&&split&&<b>{money(Math.abs(split.shares[id]??split.cents))}</b>}</button>;
          })}</div></>}
        {additional&&<div className="additional-preview" aria-live="polite"><div><span>Total additional charges</span><strong>{split?money(Object.values(split.shares).reduce((a,b)=>a+b,0)):'—'}</strong></div><small>Added to member balances, separately from subscriptions. No bank movement until payment is recorded.</small></div>}
        {draft.kind==='Wine split'&&<WineSplitOptions options={wineOptions} selected={draft.wineRounding} onSelect={mode=>patch({wineRounding:mode??'original'})} custom={customWine} customAmount={draft.wineCustomPerMember??""} onCustomAmount={value=>patch({wineCustomPerMember:value})} busy={busy}/>}
        {draft.kind==='Wine split'&&<button type="button" aria-pressed={draft.paidByClub} onClick={()=>patch({paidByClub:!draft.paidByClub})}>{draft.paidByClub&&<Check/>}Paid from club bank account</button>}
        <button disabled={busy||((draft.kind==='Wine split'||additional)&&!split)} className={quick&&draft.kind==="Payment"?"quick-entry-payment":quick&&draft.kind==="Expense"?"quick-entry-expense":"orange"}>{busy?'Saving…':editing?'Save changes':opening?'Save opening balance':draft.kind==='Wine split'?'Split bill':(draft.kind==='Subscription'||additional)?'Charge members':'Record '+draft.kind.toLowerCase()}</button>
        {quick&&<button type="button" className="entry-cancel" disabled={busy} onClick={close}>Cancel</button>}
        {editing&&<button type="button" className="entry-cancel" disabled={busy} onClick={()=>{change(undefined);fail('')}}>Cancel</button>}
      </form>}
      {member&&!report&&!error&&<DialogSkeleton label="Loading statement" rows={7} tabs/>}
      {member&&report&&<>
        <h3>{names[member]||detail?.names[member]||members.find(r=>r.id===member)?.name}</h3>
        <div className="book-options">{['',...accounts.slice(0,2)].map(a=><button key={a} aria-pressed={account===a} onClick={()=>select(a)}>{a||'All'}</button>)}</div>
        <div className="line"><span>{period?new Date(period+'-01T12:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):'All dates'}</span><span>Opening {money(report.opening)}</span></div>
        <div className="book-summary">{['Charges','Payments',report.closing<0?'Credit':'Due'].map((label,i)=><div key={label}><span>{label}</span><strong>{money([report.charges,report.payments,Math.abs(report.closing)][i])}</strong></div>)}</div>
        {!report.items.length&&!report.opening&&<p>No entries for this period.</p>}
        {report.items.map(({entry:r,value,balance})=>{
          const description=r.note&&r.note!==r.kind?r.note:'';
          const wineDetail=r.kind==='Wine split';
          const heading=r.kind==='Additional charge'?'Additional charge':r.category+' | '+(value<0?'Payment':'Charge');
          return <div className="statement-line statement-entry" key={r.id}>
            <small className="statement-date">{date(r.day)}</small>
            {(description||wineDetail)&&<strong className="statement-heading">{heading}</strong>}
            <div className="statement-charge-row">
              <div>{description?<span>{description}</span>:!wineDetail?<strong>{heading}</strong>:null}
                {wineDetail&&<small>Supplier bill {money(wineEntryAmounts(r)!.supplierCents)} | {money(wineEntryAmounts(r)!.charged)} charged to {Object.keys(r.shares).length} members</small>}
              </div>
              <strong className={value<0?'paid':'due'}>{value<0?'-':'+'}{money(Math.abs(value))}</strong>
            </div>
            <small className="statement-balance">{balance<0?'Credit':'Balance'} {money(Math.abs(balance))}</small>
          </div>;
        })}
        {detail&&<button onClick={()=>view('')}><ChevronLeft/>Back to entry</button>}
      </>}
      {detail&&!member&&!draft&&<>
        <TransactionDetails row={detail} onMember={showStatement}/>
        {confirm?<><p>Permanently delete this {detail.kind.toLowerCase()}? This removes the entire entry from every affected member and bank total. This cannot be undone.</p>
          <button className="delete-entry" disabled={busy} onClick={save}>{busy?'Deleting…':'Delete permanently'}</button><button className="entry-cancel" disabled={busy} onClick={()=>ask(false)}>Cancel</button></>:<><button onClick={()=>ask(true)} className="delete-entry">Delete {detail.kind.toLowerCase()}</button>{editableLedgerDraft(detail)&&<button className="entry-edit" onClick={()=>beginEdit(detail)}>Edit {detail.kind.toLowerCase()}</button>}</>}
      </>}
      {error&&<p role="alert">{error}</p>}
    </div></dialog>
    <dialog ref={dateDialog} className="guardian-date-dialog" aria-label="Pick date" onCancel={e=>{e.preventDefault();setDateOpen(false)}} onClick={e=>{if(e.target===e.currentTarget)setDateOpen(false)}}>
      {dateOpen&&draft&&<div><div className="line"><h2>Pick date</h2><button type="button" aria-label="Close calendar" onClick={()=>setDateOpen(false)}><X/></button></div>
        <DateCalendar value={draft.day} onSelect={day=>{setDateText(day.split('-').reverse().join('/'));patch({day});setDateOpen(false)}}/>
      </div>}
    </dialog>
  </div>;
}
