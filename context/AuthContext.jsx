'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  cerrarRecuperacion,
  enPaginaRestablecer,
  recuperacionPendiente,
} from '@/lib/chapitas/recoverySession';
import { supabase } from '@/lib/chapitas/supabaseClient';

const AuthContext = createContext(null);

export function ChapitasAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);

  const refreshAdminStatus = useCallback(async (currentSession) => {
    // La sesión del enlace de recuperación no cuenta como ingreso.
    if (!currentSession?.user || enPaginaRestablecer() || recuperacionPendiente()) {
      setIsAdmin(false);
      return;
    }
    try {
      const result = await Promise.race([
        supabase.rpc('check_is_superadmin'),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 8000),
        ),
      ]);
      const { data, error } = result;
      setIsAdmin(!error && data === true);
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootTimeout = setTimeout(() => {
      if (!cancelled) setAuthLoading(false);
    }, 10000);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (cancelled) return;
        setSession(data.session);
        try {
          await refreshAdminStatus(data.session);
        } finally {
          if (!cancelled) setAuthLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSession(null);
          setIsAdmin(false);
          setAuthLoading(false);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      refreshAdminStatus(newSession);
    });

    return () => {
      cancelled = true;
      clearTimeout(bootTimeout);
      listener.subscription.unsubscribe();
    };
  }, [refreshAdminStatus]);

  const signIn = async (email, password) => {
    if (recuperacionPendiente()) await cerrarRecuperacion(supabase);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    const { data: isAdminFlag, error: adminError } = await supabase.rpc('check_is_superadmin');
    const adminOk = !adminError && isAdminFlag === true;
    setIsAdmin(adminOk);

    if (!adminOk) {
      await supabase.auth.signOut();
      throw new Error('NOT_ADMIN');
    }

    return data;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setIsAdmin(false);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAdmin,
        authLoading,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/** Alias por compatibilidad */
export const AuthProvider = ChapitasAuthProvider;

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de ChapitasAuthProvider');
  }
  return context;
}
