import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { services } from '@/lib/guardians';
import { pendingName } from '@/lib/admin-security';
import Verify from './verify';

export const metadata = {title:'Administrator verification | Guardians',robots:{index:false,follow:false}};
export default async function VerifyPage(){
  const value = (await cookies()).get(pendingName)?.value;
  if (!value) redirect('/auth');
  const identity = await services().auth.verifySessionCookie(value,true).catch(()=>null);
  if (!identity) redirect('/auth');
  const role = await services().db.doc('admins/'+identity.uid).get();
  if (role.get('active') !== true) redirect('/auth');
  return <Verify enrolling={!role.get('mfaSecret')}/>;
}
