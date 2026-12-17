'use client';

import type { AuthResponse, AuthTokens, AuthUser } from '@marketsphere/shared';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { logoutUser } from './api';

const STORAGE_KEY = 'marketsphere_auth_session';

interface AuthState {
  user: AuthUser | null;
  tokens: AuthTokens | null;
  hydrated: boolean;
}

interface AuthContextValue extends AuthState {
  setSession: (session: AuthResponse) => void;
  updateUser: (user: AuthUser) => void;
  clearSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    tokens: null,
    hydrated: false,
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthResponse;
        setState({ user: parsed.user, tokens: parsed.tokens, hydrated: true });
        return;
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    setState((prev) => ({ ...prev, hydrated: true }));
  }, []);

  const setSession = useCallback((session: AuthResponse) => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    setState({ user: session.user, tokens: session.tokens, hydrated: true });
  }, []);

  const updateUser = useCallback((user: AuthUser) => {
    setState((prev) => {
      if (prev.tokens) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ user, tokens: prev.tokens }));
      }
      return { ...prev, user };
    });
  }, []);

  const clearSession = useCallback(async () => {
    const refreshToken = state.tokens?.refreshToken;
    window.localStorage.removeItem(STORAGE_KEY);
    setState({ user: null, tokens: null, hydrated: true });
    if (refreshToken) {
      await logoutUser(refreshToken).catch(() => undefined);
    }
  }, [state.tokens?.refreshToken]);

  return (
    <AuthContext.Provider value={{ ...state, setSession, updateUser, clearSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
