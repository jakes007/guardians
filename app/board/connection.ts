import type * as server from './actions';

async function request<T>(body:unknown[],signal?:AbortSignal):Promise<T>{
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timeout=setTimeout(abort,9000);
  signal?.addEventListener('abort',abort);
  try{
    const response=await fetch('/api/board',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:controller.signal,cache:'no-store'
    });
    if(!response.ok)throw Error('Board request failed');
    return await response.json();
  }finally{
    clearTimeout(timeout);
    signal?.removeEventListener('abort',abort);
  }
}

export function availableEvents(signal?:AbortSignal,id?:string):ReturnType<typeof server.availableEvents>{
  return request(id?['events',id]:['events'],signal);
}
export function liveRound(id:string,revision?:number,signal?:AbortSignal):ReturnType<typeof server.liveRound>{
  return request(['live',id,revision],signal);
}
export const join:typeof server.join=(...args)=>request(['join',...args]);
export const leave:typeof server.leave=id=>request(['leave',id]);
export const openMatch=(id:string,index:number,key:string,revision:number)=>request<boolean>(['open',id,index,key,revision]);
export const record:typeof server.record=(...args)=>request(['record',...args]);

export function reviewFrames(id:string,index:number,gameId:string,signal?:AbortSignal):ReturnType<typeof server.reviewFrames>{return request(['review',id,index,gameId],signal)}
