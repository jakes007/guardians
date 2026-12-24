'use client';
export function PairIdentity({team,members,primary,active=false}:{team:string;members:string[];primary?:number|null;active?:boolean}){
 const index=primary!=null&&members[primary]?primary:0;
 return <span className="pair-identity" aria-label={team}><span className="name pair-primary" title={members[index]} data-throwing={active||undefined} aria-current={active?'true':undefined}>{members[index]}</span>{members.map((name,i)=>i!==index&&<span key={i} className="pair-partner" title={name}>{name}</span>)}<span className="pair-team-name" title={team}>{team}</span></span>;
}
