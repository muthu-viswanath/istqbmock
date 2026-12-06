import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch } from './api';
import type { AuthConfig, User } from './types';
import { Navbar } from './components/Navbar';
import { LoginPage } from './pages/LoginPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { ExamPage } from './pages/ExamPage';
import { ResultPage } from './pages/ResultPage';

const TAB_SESSION_KEY = 'istqb_tab_session';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfig>({ googleEnabled: false });
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const oauthError = searchParams.get('error');

  useEffect(() => {
    const isOAuthReturn = searchParams.get('oauth') === '1';
    if (isOAuthReturn) {
      sessionStorage.setItem(TAB_SESSION_KEY, 'active');
      const next = new URLSearchParams(searchParams);
      next.delete('oauth');
      setSearchParams(next, { replace: true });
    }

    const hasTabSession = isOAuthReturn || sessionStorage.getItem(TAB_SESSION_KEY) === 'active';

    const initAuth = async () => {
      try {
        const cfgRes = await apiFetch<AuthConfig>('/api/auth/config');
        setAuthConfig(cfgRes);

        if (!hasTabSession) {
          // New window or new tab: require explicit login instead of reusing cookie
          await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
          setUser(null);
          return;
        }

        const meRes = await apiFetch<{ user: User | null }>('/api/auth/me');
        if (!meRes.user) {
          sessionStorage.removeItem(TAB_SESSION_KEY);
        }
        setUser(meRes.user);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    // Prevent browser back-button BFCache from showing stale authenticated pages
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        if (sessionStorage.getItem(TAB_SESSION_KEY) !== 'active') {
          setUser(null);
          navigate('/', { replace: true });
        } else {
          apiFetch<{ user: User | null }>('/api/auth/me')
            .then((res) => {
              if (!res.user) {
                sessionStorage.removeItem(TAB_SESSION_KEY);
                setUser(null);
                navigate('/', { replace: true });
              }
            })
            .catch(() => {
              setUser(null);
            });
        }
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleLoginSuccess = (u: User) => {
    sessionStorage.setItem(TAB_SESSION_KEY, 'active');
    setUser(u);
  };

  const handleLogout = async () => {
    sessionStorage.removeItem(TAB_SESSION_KEY);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    navigate('/', { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <img src="/istqb-logo.svg" alt="ISTQB Official Logo" className="mx-auto h-12 w-auto animate-pulse" />
          <p className="mt-3 text-xs font-semibold text-slate-500">Loading ISTQB Mock Platform...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route
          path="*"
          element={
            <LoginPage
              authConfig={authConfig}
              onLoginSuccess={handleLoginSuccess}
              oauthError={oauthError ? `Authentication error: ${oauthError}` : null}
            />
          }
        />
      </Routes>
    );
  }

  const defaultRoute = user.role === 'admin' ? '/admin' : '/dashboard';

  return (
    <Routes>
      <Route path="/exam/:attemptId" element={<ExamPage />} />
      <Route
        path="*"
        element={
          <div className="min-h-screen bg-slate-50">
            <Navbar user={user} onLogout={handleLogout} />
            <Routes>
              <Route
                path="/dashboard"
                element={<StudentDashboard user={user} onUserUpdated={(u) => setUser(u)} />}
              />
              <Route path="/results/:attemptId" element={<ResultPage />} />
              <Route
                path="/admin"
                element={
                  user.role === 'admin' ? <AdminDashboard /> : <Navigate to="/dashboard" replace />
                }
              />
              <Route path="*" element={<Navigate to={defaultRoute} replace />} />
            </Routes>
          </div>
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
