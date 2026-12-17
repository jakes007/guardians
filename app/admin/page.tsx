import { requireAdmin } from '@/lib/guardians';
import Dashboard from './dashboard';

export const metadata = { title: 'Guardians | Club admin', robots: {index:false, follow:false} };

export default async function AdminPage() {
  const user = await requireAdmin();
  return <Dashboard name={user.name || 'Admin'} />;
}
