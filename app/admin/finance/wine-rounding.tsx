'use client';
import type {WineRoundingMode,wineRoundingOptions,wineCustomPerMemberOption} from '@/lib/ledger';
import {money} from './transaction-row';

function Difference({value}:{value:number}){
  return <span className="wine-rounding-difference" data-difference={Math.sign(value)}>
    <span>{value<0?'Club absorbs':value>0?'Club Surplus':'No difference'}</span>
    <b>{value<0?'-':value>0?'+':''}{money(Math.abs(value))}</b>
  </span>;
}

export function WineSplitOptions({options,selected,onSelect,custom,customAmount,onCustomAmount,busy=false}:{options:ReturnType<typeof wineRoundingOptions>;selected?:WineRoundingMode;onSelect:(mode:WineRoundingMode|undefined)=>void;custom:ReturnType<typeof wineCustomPerMemberOption>;customAmount:string;onCustomAmount:(value:string)=>void;busy?:boolean}){
  if(!options)return <p className="wine-rounding-help">Enter the original bill and choose drinking members to compare split options.</p>;
  const choices=options.exact?[options.choices[1]]:options.choices;
  const toggle=(mode:WineRoundingMode)=>onSelect(selected===mode?undefined:mode);
  return <section className="wine-rounding" aria-label="Bill split options">
    <div className="wine-rounding-original"><span>Original supplier bill</span><strong>{money(options.supplierCents)}</strong></div>
    <p>{selected==="original"||!selected?"Original split applied.":"Alternative amount applied."} Tap an option to change the split; tap it again to restore the original.</p>
    <div className="wine-rounding-choices" role="group" aria-label="Rounding choices">{choices.map(choice=>
      <button type="button" key={choice.mode} aria-pressed={selected===choice.mode} disabled={busy||!choice.enabled} onClick={()=>toggle(choice.mode)}>
        <span className="wine-rounding-label">{options.exact?'Exact R10':choice.mode==='previous'?'Previous R10':'Next R10'}</span>
        <strong>{money(choice.perPerson)} <small>each</small></strong>
        <span className="wine-rounding-total"><span>Total charges</span><b>{money(choice.charged)}</b></span>
        <Difference value={choice.difference}/>
        {!choice.enabled&&<small>Unavailable: zero per member.</small>}
      </button>
    )}</div>
    <div className="wine-custom">
      <label>Custom amount per member (R)
        <input inputMode="decimal" placeholder="0.00" value={customAmount} disabled={busy} aria-invalid={!!customAmount&&!custom} aria-describedby="wine-custom-help" onChange={e=>onCustomAmount(e.target.value.replace(',','.'))}/>
      </label>
      <small id="wine-custom-help">{customAmount&&!custom?'Enter a valid positive amount per member within the total charge limit.':'Enter how much each selected member should pay.'}</small>
      <div className="wine-custom-preview" aria-live="polite">
        <span className="wine-rounding-total"><span>Per member</span><b>{custom?money(custom.perPerson):"-"}</b></span>
        <span className="wine-rounding-total"><span>Total charges</span><b>{custom?money(custom.charged):'—'}</b></span>
        {custom?<Difference value={custom.difference}/>:<span className="wine-rounding-difference"><span>Difference</span><b>—</b></span>}
      </div>
      <button type="button" aria-pressed={selected==='custom-per-member'} disabled={busy||!custom} onClick={()=>toggle('custom-per-member')}>{selected==='custom-per-member'?'Custom amount selected':'Use custom amount'}</button>
    </div>
    <small>The actual supplier bill and any club bank expense remain unchanged.</small>
  </section>
}