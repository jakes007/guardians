// A tiny club-night moment, not a percentage or a generic loading spinner.
export function SignInProgress(){
  return <span className="signin-progress">
    <span>Signing in…</span>
    <svg className="signin-dartboard" width="70" height="30" viewBox="0 0 70 30" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1.5">
        <circle cx="54" cy="15" r="12.2"/>
        <circle cx="54" cy="15" r="8.4"/>
        <path d="M54 3v3.6m0 16.8V27M42 15h3.6m16.8 0H66" opacity=".65"/>
        <circle cx="54" cy="15" r="3.2" fill="var(--blue)" stroke="none"/>
      </g>
      <g className="signin-impact"><circle cx="54" cy="15" r="4.5" stroke="currentColor" strokeWidth="1.6"/></g>
      {([[-4,'one'],[0,'two'],[4,'three']] as const).map(([offset,id])=><g key={id} className={'signin-dart signin-dart-'+id} transform={'translate(0 '+offset+')'}>
        <path d="M27 15h20" stroke="currentColor" strokeWidth="1.3" opacity=".45" strokeLinecap="round"/>
        <path d="M37 15h14m-13 0-4-4h7l4 4-4 4h-7l4-4" stroke="currentColor" fill="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round"/>
        <path d="m47 12 5 3-5 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
      </g>)}
    </svg>
  </span>;
}
