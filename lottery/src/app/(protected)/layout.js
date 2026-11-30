import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, readSession } from '@/lib/auth';
import { SessionProvider } from '@/components/session-provider';

export default async function ProtectedLayout({ children }) {
  const cookieStore = await cookies();
  const session = await readSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect('/login');

  return <SessionProvider initialCanWrite={session.access_level === 'read_write'}>{children}</SessionProvider>;
}
