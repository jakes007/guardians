import {records,competitionRecords} from '../records/data';
import {Records} from '../records/view';
export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Rankings'};
export default async function Page({searchParams}:{searchParams:Promise<{year?:string;view?:string;event?:string}>}){
  const params=await searchParams;
  const requested=typeof params.year==='string'?params.year:'';
  if(params.view==='competition'){
    const {competition,years,year}=await competitionRecords(requested,typeof params.event==='string'?params.event:'');
    return <Records key={year+'-competition-'+(competition.selected?.id||'')} years={years} year={year} competition={competition}/>;
  }
  const {rankings,years,year}=await records(requested,true);
  return <Records key={year+'-club'} years={years} year={year} rankings={rankings}/>;
}
