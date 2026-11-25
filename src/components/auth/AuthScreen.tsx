import { useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, Loader2, Mail, Lock } from 'lucide-react';
import { signInWithEmail, signUpWithEmail } from '../../lib/auth';

type Mode = 'signin' | 'signup';

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isSignUp = mode === 'signup';
  const canSubmit = email.trim().length > 0 && password.length >= 6 && !submitting;

  const switchMode = () => {
    setMode(isSignUp ? 'signin' : 'signup');
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const result = isSignUp
      ? await signUpWithEmail(email, password)
      : await signInWithEmail(email, password);
    setSubmitting(false);
    if (!result.ok) setError(result.error);
    else if (isSignUp) setNotice('Account created. Signing you in...');
  };

  return (
    <div className="min-h-screen bg-app-bg text-white flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center p-2.5 shadow-lg mb-4">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="black" />
              <path d="M2 17L12 22L22 17" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M2 12L12 17L22 12" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="text-2xl font-black tracking-tight">
            {isSignUp ? 'Create your studio account' : 'Sign in to your studio'}
          </h1>
          <p className="text-sm text-secondary mt-2">
            {isSignUp ? 'Your projects are saved to your account and stay private to you.' : 'Pick up where you left off on your productions.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-3xl border border-white/10 bg-app-card p-6 md:p-8 space-y-5 shadow-2xl">
          <div>
            <label htmlFor="auth-email" className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Email</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="text-xs font-bold text-secondary uppercase tracking-wider mb-2 block">Password</label>
            <div className="relative">
              <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
              <input
                id="auth-password"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? 'At least 6 characters' : 'Your password'}
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder:text-muted focus:outline-none focus:border-primary/50 transition-colors"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl border border-danger/30 bg-danger/10 text-sm text-white/85">
              <AlertTriangle size={15} className="text-danger shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div role="status" className="p-3 rounded-xl border border-success/30 bg-success/10 text-sm text-white/85">{notice}</div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl text-sm font-black bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-glow-sm active:scale-[0.99] transition-all disabled:opacity-40 disabled:pointer-events-none"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} strokeWidth={3} />}
            {submitting ? 'Please wait...' : isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-sm text-secondary mt-6">
          {isSignUp ? 'Already have an account?' : 'New to the studio?'}{' '}
          <button onClick={switchMode} className="font-bold text-primary hover:underline underline-offset-4">
            {isSignUp ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </div>
  );
}
