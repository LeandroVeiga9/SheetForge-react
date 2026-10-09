import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { authService } from '../services/authService';
import { sessionStorage } from '../services/sessionStorage';
import {
  setRefreshTokenProvider,
  setUnauthorizedHandler,
} from '../services/authEvents';
import type {
  LoginPayload,
  RegisterPayload,
  User,
} from '../types/auth';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  // true enquanto restaura a sessão salva no início do app
  initializing: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);

  // Mantém o refresh token sempre atualizado para uso dentro de callbacks
  // (closures), evitando valores "presos" do estado anterior.
  const refreshTokenRef = useRef<string | null>(null);

  // Persiste e aplica uma nova sessão (login, registro ou refresh).
  const persistSession = useCallback(
    async (res: { token: string; refresh_token: string; user: User }) => {
      refreshTokenRef.current = res.refresh_token;
      await sessionStorage.save({
        token: res.token,
        refreshToken: res.refresh_token,
        user: res.user,
      });
      setToken(res.token);
      setUser(res.user);
    },
    []
  );

  // Restaura sessão persistida ao abrir o app.
  useEffect(() => {
    (async () => {
      const saved = await sessionStorage.load();
      if (saved) {
        refreshTokenRef.current = saved.refreshToken;
        setToken(saved.token);
        setUser(saved.user);
      }
      setInitializing(false);
    })();
  }, []);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const res = await authService.login(payload);
      await persistSession(res);
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const res = await authService.register(payload);
      await persistSession(res);
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    refreshTokenRef.current = null;
    await sessionStorage.clear();
    setToken(null);
    setUser(null);
  }, []);

  // Limpa a sessão localmente sem chamar a API. Usado quando o refresh falha
  // (refresh token inválido/expirado, ex.: após o servidor reiniciar em dev):
  // o app volta automaticamente para a tela de login.
  const clearSession = useCallback(async () => {
    refreshTokenRef.current = null;
    await sessionStorage.clear();
    setToken(null);
    setUser(null);
  }, []);

  // Registra os handlers globais usados pelo apiClient:
  // - refresh provider: renova o access token via refresh token.
  // - unauthorized: limpa a sessão quando o refresh não é possível.
  useEffect(() => {
    setRefreshTokenProvider(async () => {
      const current = refreshTokenRef.current;
      if (!current) return null;
      try {
        const res = await authService.refresh(current);
        await persistSession(res);
        return res.token;
      } catch {
        return null;
      }
    });
    setUnauthorizedHandler(() => {
      void clearSession();
    });
    return () => {
      setRefreshTokenProvider(null);
      setUnauthorizedHandler(null);
    };
  }, [persistSession, clearSession]);

  const value = useMemo(
    () => ({ user, token, initializing, login, register, logout }),
    [user, token, initializing, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return ctx;
}
