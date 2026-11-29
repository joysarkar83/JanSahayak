import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import ChatPage from './pages/ChatPage.jsx';
import HelperPage from './pages/HelperPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import { apiRequest, getAuthToken, getSavedUser, setAuthToken, setSavedUser } from './utils/api.js';

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [checking, setChecking] = useState(() => Boolean(getAuthToken()));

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
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-xl font-bold text-slate-900">
        Loading JanSahayak...
      </div>
    );
  }

  return (
    <BrowserRouter>
      {user ? (
        <div className="min-h-screen flex flex-col bg-slate-100">
          <Navbar user={user} onLogout={handleLogout} />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<ChatPage user={user} onUserUpdate={setUser} />} />
              <Route path="/settings" element={<SettingsPage user={user} onUserUpdate={setUser} />} />
              <Route path="/helper/:draftId" element={<HelperPage user={user} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      ) : (
        <Routes>
          <Route path="/login" element={<LoginPage onAuthSuccess={setUser} />} />
          <Route path="/signup" element={<SignupPage onAuthSuccess={setUser} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
