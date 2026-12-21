import {records} from '../records/data';
import {Records} from '../records/view';
export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Rankings'};
export default async function Page({searchParams}:{searchParams:Promise<{year?:string}>}){
  const {rankings,years,year}=await records((await searchParams).year||"",true);
  return <Records key={year} years={years} year={year} rankings={rankings}/>;
}
