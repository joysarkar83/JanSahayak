const API_BASE = import.meta.env.VITE_API_URL || '';

export function getAuthToken() {
  return localStorage.getItem('js_token');
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('js_token', token);
  } else {
    localStorage.removeItem('js_token');
  }
}

export function getGlobalLanguage(user = null) {
  const fromLocal = localStorage.getItem('js_lang');
  const raw = user?.language || fromLocal || 'hinglish';
  return raw === 'other' ? 'hne' : raw;
}

export function setGlobalLanguage(lang) {
  const normalized = lang === 'other' ? 'hne' : lang || 'hinglish';
  localStorage.setItem('js_lang', normalized);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('js:langchange', { detail: normalized }));
  }
  return normalized;
}

export function getSavedUser() {
  try {
    const raw = localStorage.getItem('js_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSavedUser(user) {
  if (user) {
    localStorage.setItem('js_user', JSON.stringify(user));
    if (user.language) {
      localStorage.setItem('js_lang', user.language === 'other' ? 'hne' : user.language);
    }
  } else {
    localStorage.removeItem('js_user');
  }
}

export function saveDraftLocal(draft) {
  try {
    localStorage.setItem('js_offline_draft', JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

export function getDraftLocal() {
  try {
    const raw = localStorage.getItem('js_offline_draft');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiRequest(path, options = {}, { retryOnce = false } = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const exec = async () => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  };

  try {
    return await exec();
  } catch (err) {
    const isNetworkError = !err.status;
    if (retryOnce && isNetworkError) {
      await new Promise((r) => setTimeout(r, 600));
      return await exec();
    }
    throw err;
  }
}

export async function fetchTtsAudio(text, lang, signal) {
  const token = getAuthToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}/api/tts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text, lang }),
    signal
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.error || `TTS failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.arrayBuffer();
}
