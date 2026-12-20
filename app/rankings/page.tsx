import {records} from '../records/data';
import {Records} from '../records/view';
export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Rankings'};
export default async function Page(){
  const {rankings}=await records();
  return <Records rankings={rankings}/>;
}
