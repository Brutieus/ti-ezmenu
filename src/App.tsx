import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPage';
import { TokenActionPage } from './pages/TokenActionPage';
import { DashboardPage } from './pages/DashboardPage';
import { LibraryPage } from './pages/LibraryPage';
import { ScreensPage } from './pages/ScreensPage';
import { AccountPage } from './pages/AccountPage';
import { ActivatePage } from './pages/ActivatePage';
import { HelpPage, LegalPage, PrivacyKoPage, SupportPage } from './pages/HelpAndLegalPages';
import { AdminPage } from './pages/AdminPage';
import { AdminMediaPage } from './pages/AdminMediaPage';
import { BillingPage } from './pages/BillingPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: 60, color: 'var(--cream-muted)' }}>
        Loading TI EZMenu...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: 60, color: 'var(--cream-muted)' }}>
        Loading TI EZMenu...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route path="/verify-email" element={<TokenActionPage kind="verify-email" />} />
            <Route path="/reset-password" element={<TokenActionPage kind="reset-password" />} />
            <Route path="/confirm-email-change" element={<TokenActionPage kind="confirm-email-change" />} />
            <Route path="/verify-backup-email" element={<TokenActionPage kind="verify-backup-email" />} />
            <Route path="/activate" element={<ActivatePage />} />
            <Route path="/app/help" element={<HelpPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/app/billing" element={<BillingPage />} />
            <Route path="/terms" element={<LegalPage type="terms" />} />
            <Route path="/privacy" element={<LegalPage type="privacy" />} />
            <Route path="/privacy/ko" element={<PrivacyKoPage />} />
            <Route path="/support" element={<SupportPage />} />

            <Route
              path="/app"
              element={
                <RequireAuth>
                  <DashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/library"
              element={
                <RequireAuth>
                  <LibraryPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/screens"
              element={
                <RequireAuth>
                  <ScreensPage />
                </RequireAuth>
              }
            />
            <Route
              path="/app/account"
              element={
                <RequireAuth>
                  <AccountPage />
                </RequireAuth>
              }
            />
            <Route
              path="/admin/media"
              element={
                <RequireAdmin>
                  <AdminMediaPage />
                </RequireAdmin>
              }
            />
            <Route
              path="/admin/*"
              element={
                <RequireAdmin>
                  <AdminPage />
                </RequireAdmin>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
