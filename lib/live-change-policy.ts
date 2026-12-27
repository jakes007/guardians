// Score updates, record changes and presence/control changes are independently useful.
export const boardPresenceLease=45000;
export function stationPresenceIdle(seen:unknown,now:number){return !(Number(seen)>now-boardPresenceLease)}
export type LiveChangeVersions={version:string;recordsVersion:string;presenceVersion:string};
const valid=(v:unknown):v is string=>typeof v==='string'&&(v==='initial'||/^[a-f0-9-]{36}$/.test(v));
export function liveVersions(value:unknown):LiveChangeVersions{
  if(value===null)return {version:'initial',recordsVersion:'initial',presenceVersion:'initial'};
  if(!value||typeof value!=='object')throw Error('Invalid live change signal');
  const v=value as Record<string,unknown>;
  // Old rows and rolled-over deployments fall back to the existing score signal.
  const version=v.version,recordsVersion=v.records??'initial',presenceVersion=v.presence??version;
  if(!valid(version)||!valid(recordsVersion)||!valid(presenceVersion))throw Error('Invalid live change signal');
  return {version,recordsVersion,presenceVersion};
}
export function liveSignalPatch(records:boolean,presence:boolean,uuid:()=>string){
  return {version:uuid(),...(records?{records:uuid()}:{}),...(presence?{presence:uuid()}:{})};
}
export function clientLiveVersions(value:unknown):Pick<LiveChangeVersions,'version'|'presenceVersion'>|null{
  if(!value||typeof value!=='object')return null;
  const v=value as Record<string,unknown>,version=v.version,presenceVersion=v.presenceVersion??version;
  return valid(version)&&valid(presenceVersion)?{version,presenceVersion}:null;
}
