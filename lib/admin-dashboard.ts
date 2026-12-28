export type AdminDashboardMode='club'|'finance';
// Stored on the authenticated administrator role record, never chosen by email.
export function adminDashboardMode(value:unknown):AdminDashboardMode{return value==='finance'?'finance':'club'}
export function resolveAdminDashboard(defaultMode:unknown,override:unknown):AdminDashboardMode{
  return override==='finance'||override==='club'?override:adminDashboardMode(defaultMode);
}
