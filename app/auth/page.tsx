import { AuthExperience } from './auth-experience';

type AuthPageProps = { searchParams: Promise<{ mode?: string; error?: string; verified?: string }> };

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const mode = params.mode === 'signup' ? 'signup' : 'signin';
  const initialError = params.error === 'unregistered'
    ? 'Player access could not be confirmed. Check that you are using the verified email on the club register, or ask an administrator to review your details.'
    : params.error === 'player-link'
      ? 'This player or Google account is already linked. Please contact a club administrator.'
      : params.error === 'google'
        ? 'Google sign-in could not be completed. Please try again.'
        : undefined;
  return <AuthExperience key={mode} initialMode={mode} initialError={initialError} initialNotice={params.verified === '1' ? 'Email verified. Sign in to open your player account.' : undefined} />;
}
