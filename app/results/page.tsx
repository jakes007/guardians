import {records} from '../records/data';
import {Records} from '../records/view';
export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Results'};
export default async function Page(){
  const {results}=await records();
  return <Records results={results}/>;
}
