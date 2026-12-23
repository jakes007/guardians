type Props={label:string;rows?:number;variant?:'list'|'stats'|'calendar';tabs?:boolean;names?:boolean};
export function DialogSkeleton({label,rows=7,variant='list',tabs=false,names=true}:Props){
  return <div className={'dialog-placeholder placeholder-'+variant} role="status" aria-label={label} aria-busy="true">
    <div aria-hidden="true" className="placeholder-content">
      {tabs&&<div className="placeholder-tabs"><i/><i/><i/></div>}
      {variant==='stats'&&names&&<div className="placeholder-names"><i/><i/><i/></div>}
      {variant==='calendar'?<><div className="placeholder-tabs"><i/><i/><i/></div><div className="placeholder-days">{Array.from({length:35},(_,i)=><i key={i}/>)}</div></>:
      Array.from({length:rows},(_,i)=><div key={i} className="placeholder-row">{variant==='stats'?<><i/><i/><i/></>:<><i/><i/></>}</div>)}
    </div>
  </div>;
}
