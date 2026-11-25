import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './dbClient';

export type AuthResult = { ok: true } | { ok: false; error: string };

const friendlyError = (message: string): string => {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Incorrect email or password.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'An account with this email already exists. Try signing in instead.';
  if (m.includes('password should be at least')) return 'Password must be at least 6 characters.';
  if (m.includes('email not confirmed')) return 'This account has not been confirmed yet. Ask the workspace owner to turn off email confirmation.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Could not reach the server. Check your connection and try again.';
  return message;
};

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(friendlyError(error.message));
  return data.session;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return error ? { ok: false, error: friendlyError(error.message) } : { ok: true };
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (!data.session) {
    return { ok: false, error: 'Account created, but it is not active yet. Turn off email confirmation in your Supabase Authentication settings, then sign in.' };
  }
  return { ok: true };
}

export async function signOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(friendlyError(error.message));
}

export function onAuthChange(callback: (user: User | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    (async () => {
      callback(session?.user ?? null);
    })();
  });
  return () => data.subscription.unsubscribe();
}
