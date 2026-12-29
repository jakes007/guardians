'use client';
import {useContext,useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import dynamic from 'next/dynamic';
import {useRouter} from 'next/navigation';
import Link from '@/app/page-link';
import {ArrowDownLeft,ArrowUpRight,ChevronLeft,ChevronRight,Coins,Landmark,Plus,Wine,RotateCw} from 'lucide-react';
import {financeQuickActionNames} from './finance/actions';
import {QuickFinanceContext,type QuickOperation,type QuickSection} from './finance/quick-finance-context';
import {DialogSkeleton} from '@/app/modal-skeleton';
import './quick-dock.css';

const Ledger=dynamic(()=>import('./finance/ledger'),{ssr:false,loading:()=> <div className="quick-dock-sheet quick-dock-form-wait"><DialogSkeleton label="Opening finance form" rows={4}/></div>});
const categories=[
  {key:'subs',label:'Member subs',Icon:Coins,actions:[{kind:'Payment',label:'Record payment'},{kind:'Subscription',label:'Charge subs'},{kind:'Additional charge',label:'Additional charge'}]},
  {key:'wine',label:'Wine bill',Icon:Wine,actions:[{kind:'Wine split',label:'Split bill'},{kind:'Payment',label:'Record payment'}]},
  {key:'bank',label:'Finance',Icon:Landmark,actions:[{kind:'Payment',label:'Record payment'},{kind:'Expense',label:'Add expense'}]},
] as const;
type Stage='closed'|'fan'|'actions'|'loading'|'error'|'form';
type Choice={kind:QuickOperation;label:string};
const motionMs=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:330;

export default function QuickDock({financeDock,financeOverview,left,right,more}:{financeDock:boolean;financeOverview:boolean;left:ReactNode;right:ReactNode;more:ReactNode}){
  const router=useRouter(),source=useContext(QuickFinanceContext);
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),closeTrigger=useRef<HTMLButtonElement>(null),fan=useRef<HTMLDivElement>(null),sheet=useRef<HTMLDivElement>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),generation=useRef(0),active=useRef(false),restoreFocus=useRef(false);
  const [stage,setStage]=useState<Stage>('closed'),[visible,setVisible]=useState(false),[section,setSection]=useState<QuickSection>('subs'),[choice,setChoice]=useState<Choice>(),[names,setNames]=useState<Record<string,string>>({}),[notice,setNotice]=useState(''),[bottom,setBottom]=useState(24);
  const category=categories.find(c=>c.key===section)!;
  const closing=stage!=='closed'&&!visible;
  function open(){
    if(active.current)return;
    active.current=true;
    const rect=trigger.current?.getBoundingClientRect();
    if(rect)setBottom(Math.max(0,window.innerHeight-rect.bottom));
    setVisible(false);setStage('fan');setChoice(undefined);
    dialog.current?.showModal();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(active.current&&!timer.current)setVisible(true)}));
  }
  function dismiss(){
    if(!active.current||timer.current)return;
    ++generation.current;setVisible(false);
    const finish=()=>{timer.current=undefined;active.current=false;dialog.current?.close();restoreFocus.current=true;setStage('closed');setChoice(undefined)};
    if(motionMs()===0)finish();else timer.current=setTimeout(finish,motionMs());
  }
  function backToFan(){++generation.current;setStage('fan');setChoice(undefined)}
  function backToActions(){++generation.current;setStage('actions');setChoice(undefined)}
  function selectCategory(key:QuickSection){if(closing)return;setSection(key);setStage('actions')}
  async function openAction(next:Choice){
    if(closing||stage==='loading'||stage==='form')return;
    setChoice(next);setStage('loading');
    const token=++generation.current;
    try{
      // Expense has no player picker. When a ledger is already open reuse its names;
      // otherwise fetch the cached names projection, never a transaction page.
      const list=next.kind==='Expense'?{}:source?.current?.names??await financeQuickActionNames();
      if(token!==generation.current||!active.current)return;
      setNames(list);setStage('form');
    }catch{if(token===generation.current&&active.current)setStage('error')}
  }
  function saved(){
    setNotice('Entry recorded');if(toastTimer.current)clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>setNotice(''),4200);
    dismiss();
    if(source?.current)void source.current.refresh();
    else if(financeOverview)router.refresh();
  }
  useEffect(()=>{
    if(stage==='closed'){if(restoreFocus.current){restoreFocus.current=false;trigger.current?.focus({preventScroll:true})}return;}if(!visible)return;
    if(stage==='fan')fan.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
    else if(stage==='actions'||stage==='error')sheet.current?.querySelector<HTMLButtonElement>('.quick-category-action')?.focus({preventScroll:true});
    else if(stage==='loading')closeTrigger.current?.focus({preventScroll:true});
  },[stage,visible]);
  useEffect(()=>()=>{++generation.current;active.current=false;if(timer.current)clearTimeout(timer.current);if(toastTimer.current)clearTimeout(toastTimer.current)},[]);
  // Only the compact mobile/tablet dock opens this menu. A form already open
  // remains available if a user rotates or resizes the device.
  useEffect(()=>{
    const media=window.matchMedia('(min-width:1051px)');
    const check=()=>{if(media.matches&&active.current&&stage!=='form')dismiss()};
    media.addEventListener('change',check);return()=>media.removeEventListener('change',check);
  },[stage]);

  const isOpen=stage!=='closed',fanOpen=visible&&stage==='fan',sheetOpen=visible&&['actions','loading','error'].includes(stage);
  return <>
    <nav className="dock quick-dock" aria-label="Admin navigation" data-finance={financeDock||undefined} data-quick-open={isOpen||undefined}>
      <svg className="quick-dock-shape" viewBox="0 0 320 80" preserveAspectRatio="none" aria-hidden="true"><path d="M1 24Q1 3 23 3H124Q138 3 144 16Q160 42 176 16Q182 3 196 3H297Q319 3 319 24V57Q319 79 297 79H23Q1 79 1 57Z"/></svg>
      {left}
      <button type="button" className="quick-dock-plus" ref={trigger} aria-label="Quick finance actions" aria-haspopup="dialog" aria-expanded={isOpen} aria-controls="quick-finance-dialog" onClick={open}><Plus aria-hidden="true"/></button>
      {right}{more}
    </nav>
    <dialog ref={dialog} id="quick-finance-dialog" className="quick-dock-dialog" aria-label="Quick finance actions" data-visible={visible||undefined} data-stage={stage} style={{'--quick-plus-bottom':bottom+'px'} as CSSProperties} onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(stage!=='form')dismiss()}} onClick={e=>{if(e.target===e.currentTarget&&stage!=='form')dismiss()}}>
      <div ref={fan} className="quick-dock-fan" data-open={fanOpen||undefined} inert={!fanOpen}>
        <svg className="quick-dock-arc" viewBox="0 0 310 150" preserveAspectRatio="none" aria-hidden="true"><path d="M29 120Q29 17 155 17Q281 17 281 120"/></svg>
        {categories.map(({key,label,Icon},i)=><button key={key} className="quick-category" type="button" style={{'--order':i} as CSSProperties} onClick={()=>selectCategory(key)}><span><Icon aria-hidden="true"/></span><b>{label}</b></button>)}
      </div>
      <div ref={sheet} className="quick-dock-sheet" data-open={sheetOpen||undefined} inert={!sheetOpen}>
        <span className="quick-sheet-handle" aria-hidden="true"/>
        <div className="quick-sheet-heading"><h2>{category.label}</h2><button type="button" aria-label="Back to categories" onClick={backToFan}><ChevronLeft aria-hidden="true"/></button></div>
        {stage==='loading'?<DialogSkeleton label="Opening finance form" rows={3}/>:stage==='error'?<div className="quick-dock-error"><p role="alert">Could not load the member list. Try again.</p><button type="button" className="quick-category-action" onClick={()=>choice&&openAction(choice)}><RotateCw aria-hidden="true"/>Retry</button></div>:<>
          {category.actions.map(action=>{const Icon=action.kind==='Payment'?ArrowDownLeft:action.kind==='Expense'?ArrowUpRight:Plus;return <button key={action.kind} type="button" className="quick-category-action" data-tone={action.kind==='Payment'?'in':action.kind==='Expense'?'out':action.kind==='Additional charge'?'secondary':'brand'} onClick={()=>void openAction(action)}><Icon aria-hidden="true"/>{action.label}</button>})}
          <Link className="quick-view-page" href={'/admin/finance/'+section} prefetch={false} onClick={dismiss}>View page <ChevronRight aria-hidden="true"/></Link>
        </>}
      </div>
      {stage==='form'&&choice&&<Ledger key={section+choice.kind} section={section} quick={{operation:choice.kind,names,onClose:backToActions,onSaved:saved}}/>}
      <button ref={closeTrigger} className="quick-dock-plus quick-dock-close" type="button" aria-label="Close quick actions" disabled={stage==='form'} onClick={dismiss}><Plus aria-hidden="true"/></button>
    </dialog>
    {notice&&<div className="quick-dock-toast" role="status">{notice}</div>}
  </>;
}
