import { AuthExperience } from './auth-experience';

type AuthPageProps = { searchParams: Promise<{ mode?: string; error?: string }> };

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const mode = params.mode === 'signup' ? 'signup' : 'signin';
  return <AuthExperience key={mode} initialMode={mode} initialError={params.error === 'google' ? 'Google sign-in is unavailable or this account is not linked. Sign in with your password and check Settings.' : params.error === 'linked' ? 'Google account linked. Sign in to continue.' : undefined} />;
}
