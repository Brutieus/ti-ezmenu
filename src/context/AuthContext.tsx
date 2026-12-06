import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export interface AuthIdentity {
  id: string;
  provider: 'google' | 'x';
  provider_email: string | null;
  provider_handle: string | null;
  created_at: string;
}

export interface PasskeyItem {
  id: string;
  device_name: string;
  created_at: string;
  last_used_at: string | null;
}

export interface BackupEmailItem {
  id: string;
  email: string;
  verified_at: string | null;
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  email_verified_at: string | null;
  has_password: boolean;
  full_name: string;
  phone: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  screen_limit: number;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  file_limit: number;
  created_at: string;
}

export interface DevOutboxItem {
  id: string;
  to_email: string;
  subject: string;
  action_url: string | null;
  created_at: string;
}

interface AuthState {
  loading: boolean;
  user: UserProfile | null;
  identities: AuthIdentity[];
  passkeys: PasskeyItem[];
  backupEmails: BackupEmailItem[];
  authConfig: {
    turnstileSiteKey: string | null;
    devAuthMode: boolean;
    googleConfigured: boolean;
    xConfigured: boolean;
    passkeySupported: boolean;
  };
  devOutbox: DevOutboxItem[];
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [identities, setIdentities] = useState<AuthIdentity[]>([]);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [backupEmails, setBackupEmails] = useState<BackupEmailItem[]>([]);
  const [devOutbox, setDevOutbox] = useState<DevOutboxItem[]>([]);
  const [authConfig, setAuthConfig] = useState({
    turnstileSiteKey: null as string | null,
    devAuthMode: false,
    googleConfigured: true,
    xConfigured: true,
    passkeySupported: true,
  });

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user ?? null);
      setIdentities(data.identities ?? []);
      setPasskeys(data.passkeys ?? []);
      setBackupEmails(data.backupEmails ?? []);
      if (data.authConfig) setAuthConfig(data.authConfig);
      setDevOutbox(data.devOutbox ?? []);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setIdentities([]);
    setPasskeys([]);
    setBackupEmails([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        identities,
        passkeys,
        backupEmails,
        authConfig,
        devOutbox,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
