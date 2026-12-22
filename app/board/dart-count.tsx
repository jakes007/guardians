export function DartCount({count}:{count:number}){
  // A checkout can end a visit early. Use the band of its three-dart turn.
  return <span className={count<=15?'darts-green':count<=24?'darts-orange':'darts-red'}>{count}</span>;
}
