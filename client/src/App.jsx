import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { useLanguageRuntime } from './i18n/index.js';
import ChatPage from './pages/ChatPage.jsx';
import HelperPage from './pages/HelperPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import { apiRequest, getAuthToken, getSavedUser, setAuthToken, setSavedUser } from './utils/api.js';

function AnimatedRoutes({ user, setUser, handleLogout }) {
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
          <Route path="/" element={<LandingPage user={user} />} />
          <Route
            path="/login"
            element={user ? <Navigate to="/chat" replace /> : <LoginPage onAuthSuccess={setUser} />}
          />
          <Route
            path="/signup"
            element={user ? <Navigate to="/chat" replace /> : <SignupPage onAuthSuccess={setUser} />}
          />
          <Route
            path="/chat"
            element={
              user ? (
                <ChatPage user={user} onUserUpdate={setUser} onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/settings"
            element={
              user ? (
                <SettingsPage user={user} onUserUpdate={setUser} onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/helper/:draftId"
            element={
              user ? <HelperPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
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
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()));

  useLanguageRuntime(user?.language || 'hinglish');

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
      })
      .catch(() => {
        setAuthToken(null);
        setSavedUser(null);
        setUser(null);
      })
      .finally(() => setChecking(false));
  }, []);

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
        <AnimatedRoutes user={user} setUser={setUser} handleLogout={handleLogout} />
      </BrowserRouter>
    </MotionConfig>
  );
}
