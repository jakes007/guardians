export function DartCount({count}:{count:number}){
  // A checkout can end a visit early. Use the band of its three-dart turn.
  return <span className={count<=15?'darts-green':count<=24?'darts-orange':'darts-red'}>{count}</span>;
}

/** Keep the closing total and its darts-used suffix styled as one visual group. */
export function CheckoutVisit({value,darts}:{value:number;darts:number}){
  return <span className="checkout-visit-value"><span className="checkout-score">{value}</span><small className="visit-checkout" aria-label={darts+' darts used'}>{'×'}{darts}</small></span>;
}
