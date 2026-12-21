import {playerData} from './data';
import {Dashboard} from './dashboard';
import './player.css';

export const dynamic='force-dynamic';
export const metadata={title:'Guardians | My dashboard',robots:{index:false,follow:false}};

export default async function Player(){
  return <Dashboard data={await playerData()}/>;
}
