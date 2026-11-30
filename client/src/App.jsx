import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useTheme } from './hooks/useTheme.js';
import { useLanguageRuntime } from './i18n/index.js';
import ChatPage from './pages/ChatPage.jsx';
import HelperPage from './pages/HelperPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import {
  apiRequest,
  getAuthToken,
  getGlobalLanguage,
  getSavedUser,
  setAuthToken,
  setGlobalLanguage,
  setSavedUser
} from './utils/api.js';

function AnimatedRoutes({
  user,
  language,
  isDark,
  onToggleTheme,
  onLanguageChange,
  setUser,
  handleLogout
}) {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
      >
        <Routes location={location}>
          <Route
            path="/"
            element={
              <LandingPage
                user={user}
                language={language}
                isDark={isDark}
                onToggleTheme={onToggleTheme}
                onLanguageChange={onLanguageChange}
                onLogout={handleLogout}
              />
            }
          />
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/chat" replace />
              ) : (
                <LoginPage
                  language={language}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onLanguageChange={onLanguageChange}
                  onAuthSuccess={setUser}
                />
              )
            }
          />
          <Route
            path="/signup"
            element={
              user ? (
                <Navigate to="/chat" replace />
              ) : (
                <SignupPage
                  language={language}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onLanguageChange={onLanguageChange}
                  onAuthSuccess={setUser}
                />
              )
            }
          />
          <Route
            path="/chat"
            element={
              user ? (
                <ChatPage
                  user={user}
                  language={language}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onLanguageChange={onLanguageChange}
                  onUserUpdate={setUser}
                  onLogout={handleLogout}
                />
              ) : (
                <Navigate to="/login?next=/chat" replace />
              )
            }
          />
          <Route
            path="/settings"
            element={
              user ? (
                <SettingsPage
                  user={user}
                  language={language}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onLanguageChange={onLanguageChange}
                  onUserUpdate={setUser}
                  onLogout={handleLogout}
                />
              ) : (
                <Navigate to="/login?next=/settings" replace />
              )
            }
          />
          <Route
            path="/helper/:draftId"
            element={
              user ? (
                <HelperPage
                  user={user}
                  language={language}
                  isDark={isDark}
                  onToggleTheme={onToggleTheme}
                  onLanguageChange={onLanguageChange}
                  onLogout={handleLogout}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [language, setLanguage] = useState(() => getGlobalLanguage(getSavedUser()));
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()));
  const { isDark, toggleTheme } = useTheme();

  useLanguageRuntime(language);

  useEffect(() => {
    const onLangEvent = (e) => {
      if (e?.detail) setLanguage(e.detail);
    };
    window.addEventListener('js:langchange', onLangEvent);
    return () => window.removeEventListener('js:langchange', onLangEvent);
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setChecking(false);
      return;
    }
    apiRequest('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        setSavedUser(data.user);
        if (data.user?.language) {
          const norm = setGlobalLanguage(data.user.language);
          setLanguage(norm);
        }
      })
      .catch(() => {
        setAuthToken(null);
        setSavedUser(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

  const handleGlobalLanguageChange = useCallback(
    async (nextLang) => {
      const normalized = setGlobalLanguage(nextLang);
      setLanguage(normalized);
      if (user) {
        const updatedUser = { ...user, language: normalized };
        setUser(updatedUser);
        setSavedUser(updatedUser);
        try {
          await apiRequest('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ language: normalized })
          });
        } catch {
          // persisted locally
        }
      }
    },
    [user]
  );

  function handleLogout() {
    setAuthToken(null);
    setSavedUser(null);
    setUser(null);
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg text-ink text-lg font-medium">
        Loading JanSahayak...
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AnimatedRoutes
          user={user}
          language={language}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onLanguageChange={handleGlobalLanguageChange}
          setUser={setUser}
          handleLogout={handleLogout}
        />
      </BrowserRouter>
    </MotionConfig>
  );
}
