import {notFound} from 'next/navigation';
import {previewData} from '@/app/player/data';
import {Dashboard} from '@/app/player/dashboard';
import '@/app/player/player.css';

export const dynamic='force-dynamic';
export const metadata={title:'Guardians | Player preview',robots:{index:false,follow:false}};

export default async function PlayerPreview({params}:{params:Promise<{id:string}>}){
  const data=await previewData((await params).id);
  if(!data)notFound();
  return <Dashboard data={data} preview/>;
}
