import { requireAdmin } from '@/lib/guardians';
import Dashboard from './dashboard';
import {digest} from '@/lib/admin-security';
import {NotificationPrompt} from '../notification-prompt';

export const metadata = { title: 'Guardians | Club admin', robots: {index:false, follow:false} };

export default async function AdminPage() {
  const user = await requireAdmin();
  return <><Dashboard name={user.name || 'Admin'} /><NotificationPrompt role="admin" owner={digest('push:admin:'+user.uid)}/></>;
}
