import { createContext, useContext, useEffect, useState } from 'react';
import { api, TOKEN_KEY } from './api';

export interface Session {
  user: { id: string; email: string; fullName: string | null; role: string };
  tenant: { id: string; name: string; createdAt: string };
  settings: Record<string, unknown>;
  subscription: {
    status: string;
    trialEndsAt: string;
    dueDate: string;
    daysUntilDue: number;
    canWrite: boolean;
    canSendSms: boolean;
  };
}

interface AuthContextValue {
  session: Session | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { tenantName: string; email: string; password: string; fullName?: string }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setSession(null);
      setLoading(false);
      return;
    }
    try {
      const response = await api.get('/auth/me');
      setSession(response.data);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, response.data.accessToken);
    await refresh();
  };

  const register = async (payload: { tenantName: string; email: string; password: string; fullName?: string }) => {
    const response = await api.post('/auth/register', payload);
    localStorage.setItem(TOKEN_KEY, response.data.accessToken);
    await refresh();
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setSession(null);
    window.location.href = '/login';
  };

  return (
    <AuthContext.Provider value={{ session, loading, refresh, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
