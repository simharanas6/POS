import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import type { AppUser, Role } from '@/lib/types';

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInFallback: (identifier: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  isSuperAdmin: boolean;
  role: Role | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (session: { user: { id: string } } | null) => {
    if (!session) {
      setUser(null);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();
    if (error) {
      setUser(null);
    } else if (data && data.is_active) {
      setUser(data as AppUser);
    } else {
      await supabase.auth.signOut();
      setUser(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      loadProfile(data.session as unknown as { user: { id: string } } | null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        await loadProfile(session as unknown as { user: { id: string } } | null);
      })();
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    if (authError) {
      return { error: authError.message };
    }
    return { error: null };
  };

  const signInFallback = async (identifier: string, password: string): Promise<{ error: string | null }> => {
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ action: 'sign_in', identifier, password }),
      });
      const body = await res.json();
      if (!res.ok || body.error || !body.session) {
        return { error: body.error ?? `Sign-in failed (${res.status}).` };
      }
      const { error: setErr } = await supabase.auth.setSession({
        access_token: body.session.access_token,
        refresh_token: body.session.refresh_token,
      });
      if (setErr) {
        return { error: setErr.message };
      }
      return { error: null };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Sign-in failed.' };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const isSuperAdmin: boolean = user?.role === ('super_admin' as Role);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signInFallback, signOut, isSuperAdmin, role: user?.role ?? null }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
