'use server';
import {reportStats} from './data';
import {sameOrigin} from '@/lib/admin-security';

export async function matchStats(year:string,id:string){
  if(!await sameOrigin())return null;
  return reportStats(year,id);
}
