import type {MemberStats} from '@/lib/match-stats';

export function IndividualStats({members,teams,stats}:{members:string[][];teams:string[];stats?:MemberStats[][]}){
  return <div className="individual-stats"><h3>Individual statistics</h3>{members.map((pair,p)=><section key={p}><h4>{teams[p]}</h4>{pair.map((name,i)=>{
    const v=stats?.[p]?.[i];
    const metrics:[string,number][]=[['High',v?.highest??0],['100+',v?.tons??0],['140+',v?.big??0],['180s',v?.max??0],['Finishes',v?.finishes??0]];
    return <div className="individual-row" key={i}>
      <strong className="individual-name">{name}</strong>
      <span className="individual-summary"><span><b>{v?.darts?(3*v.points/v.darts).toFixed(2):'0.00'}</b> avg</span><span><b>{v?.darts??0}</b> darts</span></span>
      <dl className="individual-metrics">{metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>;
  })}</section>)}</div>;
}
