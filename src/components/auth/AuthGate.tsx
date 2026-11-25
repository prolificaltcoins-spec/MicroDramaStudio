import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { getSession, onAuthChange } from '../../lib/auth';
import { AuthScreen } from './AuthScreen';

interface AuthGateProps {
  children: (userEmail: string) => ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSession()
      .then((session) => { if (!cancelled) setEmail(session?.user.email ?? null); })
      .catch(() => { if (!cancelled) setEmail(null); })
      .finally(() => { if (!cancelled) setChecking(false); });
    const unsubscribe = onAuthChange((user) => {
      if (cancelled) return;
      setEmail(user?.email ?? null);
      setChecking(false);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen bg-app-bg flex items-center justify-center">
        <Loader2 size={22} className="animate-spin text-primary" />
      </div>
    );
  }

  if (!email) return <AuthScreen />;

  return <>{children(email)}</>;
}
