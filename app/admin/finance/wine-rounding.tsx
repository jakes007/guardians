'use client';
import type {WineRoundingMode,wineRoundingOptions} from '@/lib/ledger';
import {money} from './transaction-row';
export function WineSplitOptions({options,selected,onSelect,busy=false}:{options:ReturnType<typeof wineRoundingOptions>;selected?:WineRoundingMode;onSelect:(mode:WineRoundingMode)=>void;busy?:boolean}){
  if(!options)return <p className="wine-rounding-help">Enter the original bill and choose drinking members to compare rounding options.</p>;
  const choices=options.exact?[options.choices[1]]:options.choices;
  return <section className="wine-rounding" aria-label="Bill rounding">
    <div className="wine-rounding-original"><span>Original supplier bill</span><strong>{money(options.supplierCents)}</strong></div>
    <p>Choose how much each selected member will be charged.</p>
    <div className="wine-rounding-choices" role="group" aria-label="Rounding choices">{choices.map(choice=>
      <button type="button" key={choice.mode} aria-pressed={selected===choice.mode} disabled={busy||!choice.enabled} onClick={()=>onSelect(choice.mode)}>
        <span className="wine-rounding-label">{options.exact?'Exact R10':choice.mode==='previous'?'Previous R10':'Next R10'}</span>
        <strong>{money(choice.perPerson)} <small>each</small></strong>
        <span>Total charges <b>{money(choice.charged)}</b></span>
        <span className="wine-rounding-difference" data-difference={Math.sign(choice.difference)}>{choice.difference<0?'Club absorbs ':choice.difference>0?'Surplus ':'No difference '}{choice.difference<0?'−':choice.difference>0?'+':''}{money(Math.abs(choice.difference))}</span>
        {!choice.enabled&&<small>Unavailable: zero per member.</small>}
      </button>
    )}</div>
    <small>Only member charges are rounded. The actual supplier bill and any club bank expense remain unchanged.</small>
  </section>
}