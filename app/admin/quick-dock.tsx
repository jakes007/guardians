'use client';
import {useContext,useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import dynamic from 'next/dynamic';
import {useRouter} from 'next/navigation';
import Link from '@/app/page-link';
import {ArrowDownLeft,ArrowUpRight,ChevronLeft,ChevronRight,Coins,Landmark,Plus,Wine,RotateCw,ReceiptText,Split} from 'lucide-react';
import {financeQuickActionNames} from './finance/actions';
import {QuickFinanceContext,type QuickOperation,type QuickSection} from './finance/quick-finance-context';
import './quick-dock.css';

const loadLedger=()=>import('./finance/ledger');
const Ledger=dynamic(loadLedger,{ssr:false,loading:()=>null});
const categories=[
  {key:'subs',label:'Member subs',Icon:Coins,actions:[{kind:'Payment',label:'Record payment'},{kind:'Subscription',label:'Charge subs'},{kind:'Additional charge',label:'Additional charge'}]},
  {key:'wine',label:'Wine bill',Icon:Wine,actions:[{kind:'Wine split',label:'Split bill'},{kind:'Payment',label:'Record payment'}]},
  {key:'bank',label:'Finance',Icon:Landmark,actions:[{kind:'Payment',label:'Record payment'},{kind:'Expense',label:'Add expense'}]},
] as const;
type Stage='closed'|'fan'|'actions'|'loading'|'error'|'form';
type Choice={kind:QuickOperation;label:string};
const LIFT_MS=340, FAN_MS=630, HANDOFF_MS=60, SOFT_FAN_MS=340, SOFT_EXIT_MS=180;
const actionIcons={
  'Payment':ArrowDownLeft,'Expense':ArrowUpRight,'Wine split':Split,
  'Subscription':Coins,'Additional charge':ReceiptText,
};
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Reduced motion keeps every icon in its final position and fades it in sequence.
// The same reversible timeline provides right-to-left dismissal without sweeping
// motion, scaling, or spinning an element when the OS prefers less motion.
function animateSoftFan(root:HTMLDivElement):Animation[]{
  const icons=[...root.querySelectorAll<HTMLButtonElement>('.quick-category')];
  const timing={duration:SOFT_FAN_MS,fill:'both' as const};
  const animations=icons.map((icon,i)=>icon.animate([
    {opacity:0,offset:0},{opacity:0,offset:i*.23},
    {opacity:1,offset:i*.23+.54},{opacity:1,offset:1}
  ],timing));
  const path=root.querySelector<SVGPathElement>('.quick-dock-arc path');
  if(path)animations.push(path.animate([{opacity:0},{opacity:1}],timing));
  return animations;
}
// Every icon travels from its predecessor's centre, on one reversible timeline.
function animateFan(root:HTMLDivElement,delay:number,buttonHeight:number):Animation[]{
  const icons=[...root.querySelectorAll<HTMLButtonElement>('.quick-category')];
  const [left,top,right]=icons.map(icon=>{
    const r=icon.querySelector('span')!.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  });
  const radius=left.y-top.y;
  // The fan base sits 54px above the raised button's lower edge.
  const initial={x:top.x,y:root.getBoundingClientRect().bottom+54-buttonHeight/2};
  const starts=[initial,left,top],ends=[left,top,right];
  const timing={duration:FAN_MS,delay,fill:'both' as const};
  const animations:Animation[]=[];
  // A single ease per flight keeps velocity continuous through the apex.
  // Overlap the handoffs slightly and reveal each label as its icon settles.
  const frames=Array.from({length:61},(_,n)=>{
    const offset=n/60;
    const progress=icons.map((_,i)=>{
      const t=Math.max(0,Math.min(1,(offset-i*.28)/.44));
      return (1-Math.cos(Math.PI*t))/2;
    });
    return {offset,progress};
  });
  icons.forEach((icon,i)=>{
    const start=starts[i],dest=ends[i];
    animations.push(icon.animate(frames.map(({offset,progress})=>{
      const t=progress[i],angle=t*Math.PI/2;
      const x=i===0?(start.x-dest.x)*(1-t)**2:i===1?-radius*Math.cos(angle):radius*(Math.sin(angle)-1);
      const y=i===0?(start.y-dest.y)*(1-t*t):i===1?radius*(1-Math.sin(angle)):-radius*Math.cos(angle);
      return {offset,transform:'translate('+x+'px,'+y+'px) scale('+(.68+.32*t)+')',opacity:Math.min(1,2*t)};
    }),timing));
    const label=icon.querySelector('b')!;
    animations.push(label.animate([{opacity:0,offset:0},{opacity:0,offset:i*.28+.22},{opacity:1,offset:i*.28+.44},{opacity:1,offset:1}],timing));
  });
  const path=root.querySelector<SVGPathElement>('.quick-dock-arc path');
  if(path)animations.push(path.animate(frames.map(({offset,progress})=>({
    offset,strokeDashoffset:String(1-(progress[1]+progress[2])/2)
  })),timing));
  return animations;
}

export default function QuickDock({financeDock,financeOverview,desktopDock=false,left,right,more}:{financeDock:boolean;financeOverview:boolean;desktopDock?:boolean;left:ReactNode;right:ReactNode;more:ReactNode}){
  const router=useRouter(),source=useContext(QuickFinanceContext);
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),closeTrigger=useRef<HTMLButtonElement>(null),fan=useRef<HTMLDivElement>(null),sheet=useRef<HTMLDivElement>(null);
  const fanDelay=useRef(0);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),generation=useRef(0),active=useRef(false),restoreFocus=useRef(false),fanAnimations=useRef<Animation[]>([]);
  const [stage,setStage]=useState<Stage>('closed'),[visible,setVisible]=useState(false),[section,setSection]=useState<QuickSection>('subs'),[choice,setChoice]=useState<Choice>(),[names,setNames]=useState<Record<string,string>>({}),[notice,setNotice]=useState(''),[formReady,setFormReady]=useState(false),[returnDelay,setReturnDelay]=useState(0);
  const category=categories.find(c=>c.key===section)!;
  const closing=stage!=='closed'&&!visible;
  function open(){
    if(active.current)return;
    active.current=true;
    fanDelay.current=LIFT_MS-HANDOFF_MS;if(reducedMotion())fanDelay.current=0;setReturnDelay(0);
    setVisible(false);setStage('fan');setChoice(undefined);setFormReady(false);
    dialog.current?.showModal();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(active.current&&!timer.current)setVisible(true)}));
  }
  function dismiss(){
    if(!active.current||timer.current)return;
    ++generation.current;setVisible(false);
    const finish=()=>{timer.current=undefined;active.current=false;dialog.current?.close();restoreFocus.current=true;setStage('closed');setChoice(undefined)};
    const elapsed=stage==='fan'&&fanAnimations.current.length?Math.max(...fanAnimations.current.map(a=>Number(a.currentTime)||0)):0;
    const reduce=reducedMotion();
    const delay=reduce?Math.min(SOFT_FAN_MS,elapsed):Math.max(0,elapsed-fanDelay.current-HANDOFF_MS);
    setReturnDelay(delay);
    const duration=reduce?Math.max(delay,SOFT_EXIT_MS)+30:delay+LIFT_MS+30;
    timer.current=setTimeout(finish,duration);
  }
  function backToFan(){++generation.current;fanDelay.current=0;setStage('fan');setChoice(undefined)}
  function backToActions(){++generation.current;setFormReady(false);setStage('actions');setChoice(undefined)}
  function selectCategory(key:QuickSection){if(closing)return;setSection(key);setStage('actions');void loadLedger().catch(()=>{})}
  async function openAction(next:Choice){
    if(closing||stage==='loading'||stage==='form')return;
    setChoice(next);setFormReady(false);setStage('loading');
    const token=++generation.current;
    try{
      // Expense has no player picker. When a ledger is already open reuse its names;
      // otherwise fetch the cached names projection, never a transaction page.
      const list=next.kind==='Expense'?{}:source?.current?.names??await financeQuickActionNames();
      await loadLedger();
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
  const isOpen=stage!=='closed';
  useLayoutEffect(()=>{
    if(!isOpen)return;
    // Both buttons share the same resting centre, including after a rotation.
    const align=()=>{
      const rect=trigger.current?.getBoundingClientRect(),modal=dialog.current;
      if(!rect?.width||!modal)return;
      modal.style.setProperty('--quick-rest-bottom',modal.getBoundingClientRect().bottom-rect.bottom+'px');
      modal.style.setProperty('--quick-center',rect.left+rect.width/2+'px');
    };
    align();
    window.addEventListener('resize',align);
    return ()=>window.removeEventListener('resize',align);
  },[isOpen]);
  useLayoutEffect(()=>{
    if(stage!=='fan'){
      // Preserve the current pose during the fade into the action sheet.
      if(stage==='actions'){fanAnimations.current.forEach(a=>a.pause());return}
      fanAnimations.current.forEach(a=>a.cancel());fanAnimations.current=[];
      return;
    }
    if(!fan.current)return;
    if(visible){
      fanAnimations.current.forEach(a=>a.cancel());
      fanAnimations.current=reducedMotion()?animateSoftFan(fan.current):animateFan(fan.current,fanDelay.current,closeTrigger.current?.getBoundingClientRect().height||56);
    }
    else if(timer.current)fanAnimations.current.forEach(a=>{if(a.playbackRate>0)a.reverse()});
  },[stage,visible]);
  useEffect(()=>()=>{fanAnimations.current.forEach(a=>a.cancel());++generation.current;active.current=false;if(timer.current)clearTimeout(timer.current);if(toastTimer.current)clearTimeout(toastTimer.current)},[]);
  // Only the compact mobile/tablet dock opens this menu. A form already open
  // remains available if a user rotates or resizes the device.
  useEffect(()=>{
    const media=window.matchMedia('(min-width:1051px)');
    const check=()=>{if(!desktopDock&&media.matches&&active.current&&stage!=='form')dismiss()};
    media.addEventListener('change',check);return()=>media.removeEventListener('change',check);
  },[stage,desktopDock]);

  const fanOpen=visible&&stage==='fan',sheetOpen=visible&&(['actions','loading','error'].includes(stage)||(stage==='form'&&!formReady)),pending=stage==='loading'||stage==='form';
  const motion={'--quick-lift-time':LIFT_MS+'ms','--quick-close-delay':returnDelay+'ms'} as CSSProperties;
  return <>
    <nav className="dock quick-dock" aria-label="Admin navigation" data-desktop={desktopDock||undefined} data-finance={financeDock||undefined} style={motion} data-raised={visible||undefined} data-quick-open={isOpen||undefined}>
      <svg className="quick-dock-shape" viewBox="0 0 320 80" preserveAspectRatio="none" aria-hidden="true"><path d="M1 24Q1 2 23 2H112C128 2 130 2 160 2C190 2 192 2 208 2H297Q319 2 319 24V57Q319 79 297 79H23Q1 79 1 57Z"/></svg>
      {left}
      <button type="button" className="quick-dock-plus" ref={trigger} aria-label="Quick finance actions" aria-haspopup="dialog" aria-expanded={isOpen} aria-controls="quick-finance-dialog" onClick={open}><Plus aria-hidden="true"/></button>
      {right}{more}
    </nav>
    <dialog ref={dialog} id="quick-finance-dialog" className="quick-dock-dialog" data-desktop={desktopDock||undefined} aria-label="Quick finance actions" data-visible={visible||undefined} data-closing={closing&&timer.current!==undefined||undefined} data-stage={stage} style={motion} onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(stage!=='form')dismiss()}} onClick={e=>{if(e.target===e.currentTarget&&stage!=='form')dismiss()}}>
      <div ref={fan} className="quick-dock-fan" data-fan-stage={stage==='fan'||undefined} data-open={fanOpen||undefined} inert={!fanOpen}>
        <svg className="quick-dock-arc" viewBox="0 0 200 100" aria-hidden="true"><path pathLength="1" d="M0 100 A100 100 0 0 1 200 100"/></svg>
        {categories.map(({key,label,Icon})=><button key={key} className="quick-category" type="button" data-section={key} onClick={()=>selectCategory(key)}><span><Icon aria-hidden="true"/></span><b>{label}</b></button>)}
      </div>
      <div ref={sheet} className="quick-dock-sheet" data-open={sheetOpen||undefined} data-handoff={stage==='form'||undefined} inert={!sheetOpen||stage==='form'}>
        <div className="quick-sheet-heading"><button type="button" aria-label="Back to categories" onClick={backToFan}><ChevronLeft aria-hidden="true"/></button><h2>{category.label}</h2><category.Icon aria-hidden="true"/></div>
        {stage==='error'?<div className="quick-dock-error"><p role="alert">Could not load the member list. Try again.</p><button type="button" className="quick-category-action" onClick={()=>choice&&openAction(choice)}><RotateCw aria-hidden="true"/>Retry</button></div>:<>
          {category.actions.map(action=>{const loading=pending&&choice?.kind===action.kind;const Icon=loading?RotateCw:actionIcons[action.kind];return <button key={action.kind} type="button" className="quick-category-action" data-tone={action.kind==='Payment'?'in':action.kind==='Expense'?'out':action.kind==='Additional charge'?'secondary':'brand'} disabled={pending} aria-busy={loading||undefined} onClick={()=>void openAction(action)}><Icon aria-hidden="true"/>{loading?'Opening…':action.label}<ChevronRight aria-hidden="true"/></button>})}
          <Link className="quick-view-page" href={'/admin/finance/'+section} prefetch={false} aria-disabled={pending||undefined} onClick={e=>{if(pending){e.preventDefault();return}dismiss()}}>View page <ChevronRight aria-hidden="true"/></Link>
        </>}
      </div>
      {stage==='form'&&choice&&<Ledger key={section+choice.kind} section={section} quick={{operation:choice.kind,names,onClose:backToActions,onSaved:saved,origin:()=>sheet.current?.getBoundingClientRect(),onPresented:()=>setFormReady(true),onReturning:()=>setFormReady(false)}}/>}
      <button ref={closeTrigger} className="quick-dock-plus quick-dock-close" type="button" aria-label="Close quick actions" disabled={stage==='form'} onClick={dismiss}><Plus aria-hidden="true"/></button>
    </dialog>
    {notice&&<div className="quick-dock-toast" role="status">{notice}</div>}
  </>;
}
