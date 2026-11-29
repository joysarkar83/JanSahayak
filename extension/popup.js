const loginView = document.getElementById('loginView');
const draftView = document.getElementById('draftView');
const loginForm = document.getElementById('loginForm');
const apiBaseInput = document.getElementById('apiBaseInput');
const phoneInput = document.getElementById('phoneInput');
const passwordInput = document.getElementById('passwordInput');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const schemeNameEl = document.getElementById('schemeName');
const fieldsListEl = document.getElementById('fieldsList');
const fillBtn = document.getElementById('fillBtn');
const refreshBtn = document.getElementById('refreshBtn');
const fillStatusEl = document.getElementById('fillStatus');
const draftErrorEl = document.getElementById('draftError');

let currentDraft = null;
let currentScheme = null;

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideEl(el) {
  el.classList.add('hidden');
}

async function getStoredAuth() {
  return chrome.storage.local.get(['token', 'apiBase']);
}

async function loadLatestDraft() {
  hideEl(draftErrorEl);
  hideEl(fillStatusEl);
  fieldsListEl.innerHTML = '';

  const { token, apiBase = 'http://localhost:5000' } = await getStoredAuth();
  if (!token) {
    showLoginView();
    return;
  }

  try {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/drafts/latest`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      await chrome.storage.local.remove('token');
      showLoginView();
      return;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch latest draft');

    if (!data.draft || !data.scheme) {
      schemeNameEl.textContent = 'No draft found yet. Create a draft in JanSahayak first.';
      currentDraft = null;
      currentScheme = null;
      return;
    }

    currentDraft = data.draft;
    currentScheme = data.scheme;
    schemeNameEl.textContent = currentScheme.name;

    for (const key of currentScheme.requiredFields) {
      const val = currentDraft.fields?.[key];
      const hasVal = val !== undefined && val !== null && val !== '';

      const li = document.createElement('li');
      li.className = 'field-item';

      const info = document.createElement('div');
      const keyDiv = document.createElement('div');
      keyDiv.className = 'field-key';
      keyDiv.textContent = key.replace(/_/g, ' ');

      const valDiv = document.createElement('div');
      valDiv.className = hasVal ? 'field-val' : 'field-val field-empty';
      valDiv.textContent = hasVal ? String(val) : 'Pending / Empty';

      info.appendChild(keyDiv);
      info.appendChild(valDiv);

      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn-small';
      copyBtn.textContent = 'Copy';
      copyBtn.disabled = !hasVal;
      copyBtn.addEventListener('click', () => {
        if (!hasVal) return;
        navigator.clipboard.writeText(String(val));
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          copyBtn.textContent = 'Copy';
        }, 1400);
      });

      li.appendChild(info);
      li.appendChild(copyBtn);
      fieldsListEl.appendChild(li);
    }
  } catch (err) {
    showError(draftErrorEl, err.message);
  }
}

function showLoginView() {
  loginView.classList.remove('hidden');
  draftView.classList.add('hidden');
  logoutBtn.classList.add('hidden');
}

function showDraftView() {
  loginView.classList.add('hidden');
  draftView.classList.remove('hidden');
  logoutBtn.classList.remove('hidden');
  loadLatestDraft();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideEl(loginError);
  const apiBase = apiBaseInput.value.trim().replace(/\/$/, '');
  const phone = phoneInput.value.trim();
  const password = passwordInput.value;

  try {
    const res = await fetch(`${apiBase}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    await chrome.storage.local.set({ token: data.token, apiBase });
    showDraftView();
  } catch (err) {
    showError(loginError, err.message);
  }
});

logoutBtn.addEventListener('click', async () => {
  await chrome.storage.local.remove('token');
  showLoginView();
});

refreshBtn.addEventListener('click', loadLatestDraft);

fillBtn.addEventListener('click', async () => {
  hideEl(draftErrorEl);
  hideEl(fillStatusEl);
  if (!currentDraft || !currentScheme) {
    showError(draftErrorEl, 'No active draft to fill.');
    return;
  }

  try {
    const mapRes = await fetch(chrome.runtime.getURL('fieldMap.json'));
    const allMaps = await mapRes.json();
    const schemeFieldMap = allMaps[currentScheme.id] || {};

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showError(draftErrorEl, 'No active browser tab found.');
      return;
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['content.js']
    });

    const frameResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (payload) => {
        if (typeof window.__janSahayakFill === 'function') {
          return window.__janSahayakFill(payload);
        }
        return { filled: 0, total: payload.scheme?.requiredFields?.length || 0 };
      },
      args: [
        {
          draft: currentDraft,
          scheme: currentScheme,
          fieldMap: schemeFieldMap,
          showBanner: false
        }
      ]
    });

    const totalFilled = frameResults.reduce((acc, item) => acc + (item.result?.filled || 0), 0);
    const totalFields = currentScheme.requiredFields.length;

    // Show unified on-page banner in the top frame
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (filled, total) => {
        if (typeof window.__janSahayakShowBanner === 'function') {
          window.__janSahayakShowBanner(filled, total);
        }
      },
      args: [totalFilled, totalFields]
    });

    fillStatusEl.textContent = `Filled ${totalFilled} of ${totalFields}. Please verify before submitting.`;
    fillStatusEl.classList.remove('hidden');
  } catch (err) {
    showError(draftErrorEl, err.message);
  }
});

(async function init() {
  const { token, apiBase } = await getStoredAuth();
  if (apiBase) apiBaseInput.value = apiBase;
  if (token) {
    showDraftView();
  } else {
    showLoginView();
  }
})();
