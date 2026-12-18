import { AuthExperience } from './auth-experience';

type AuthPageProps = { searchParams: Promise<{ mode?: string; error?: string }> };

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = await searchParams;
  const mode = params.mode === 'signup' ? 'signup' : 'signin';
  return <AuthExperience key={mode} initialMode={mode} initialError={params.error === 'google' ? 'Google sign-in could not be completed. Please try again.' : undefined} />;
}
