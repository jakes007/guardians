import {records} from '../records/data';
import {Records} from '../records/view';
export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Results'};
export default async function Page({searchParams}:{searchParams:Promise<{year?:string}>}){
  const {results,years,year}=await records((await searchParams).year||"",false);
  return <Records key={year} years={years} year={year} results={results}/>;
}
