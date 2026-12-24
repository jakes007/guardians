'use client';
export function PairMembers({members,active}:{members:string[];active?:number|null}){
 return <div className="pair-members" aria-label="Pair members">{members.map((name,i)=><span key={i} title={name} data-throwing={active===i||undefined} aria-current={active===i?'true':undefined}>{active===i&&<i aria-label="To throw"/>}<span>{name}</span></span>)}</div>;
}
