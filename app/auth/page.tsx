import { setupMailReady } from '@/lib/setup-email';
import { currentPlayer } from '@/lib/guardians';
import { redirect } from 'next/navigation';
import { AuthExperience } from './auth-experience';
import {notificationDestination,notificationRequested} from '@/lib/notification-navigation';

type AuthPageProps = { searchParams: Promise<{ mode?: string; error?: string; verified?: string; passwordChanged?: string; google?: string; notification?: string|string[] }> };

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  if (params.mode === 'signup') redirect(notificationDestination('/auth',notificationRequested(params.notification)));
  const mode = params.mode === 'setup' ? 'signup' : 'signin';
  const verifiedPlayer = params.google === '1' && mode === 'signup' ? await currentPlayer() : null;
  const initialError = params.error === 'reset-pending'
    ? 'Your access reset is unfinished. Ask the club administrator to retry it.'
    : params.error === 'session-ended'
    ? 'Your session ended. Please sign in again.'
    : params.error === 'unregistered'
    ? 'Player access could not be confirmed. Check that you are using the verified email on the club register, or ask an administrator to review your details.'
    : params.error === 'player-link'
      ? 'This player or Google account is already linked. Please contact a club administrator.'
      : params.error === 'google'
        ? 'Google sign-in could not be completed. Please try again.'
        : undefined;
  // A setup cookie refresh can change the server mode after pushState. Keep the active form mounted.
  return <AuthExperience codesEnabled={setupMailReady()} initialMode={mode} googleEmail={verifiedPlayer?.email} initialError={initialError} initialNotice={verifiedPlayer ? 'Google confirmed. Enter your password twice to finish.' : params.passwordChanged === '1' ? 'Password saved. Sign in with your new password.' : params.verified === '1' ? 'Return to your setup screen or sign in here.' : undefined} />;
}
