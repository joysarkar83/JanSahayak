(() => {
  const PINCODE_ALLOW_PATTERN = /\b(pin\s*code|pincode|postal\s*pin|postal\s*code)\b|पिन\s*कोड|पिनकोड/i;
  const SENSITIVE_PATTERN =
    /\b(captcha|otp|one\s*time\s*password|login|sign\s*in|password|passcode|submit|verify|atm\s*pin|mpin|upi\s*pin|tpin|security\s*pin)\b|कैप्चा|ओटीपी|पासवर्ड|लॉगिन/i;

  const OPTION_ALIASES = {
    cg: 'chhattisgarh',
    mp: 'madhya pradesh',
    up: 'uttar pradesh',
    rj: 'rajasthan',
    br: 'bihar',
    jh: 'jharkhand',
    od: 'odisha',
    mh: 'maharashtra',
    obc: 'other backward class',
    sc: 'scheduled caste',
    st: 'scheduled tribe',
    gen: 'general',
    male: 'male',
    purush: 'male',
    m: 'male',
    female: 'female',
    mahila: 'female',
    f: 'female'
  };

  function normalizeText(str) {
    return String(str || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_\-./\\:()[\]*]+/g, ' ')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenize(str) {
    const norm = normalizeText(str);
    return norm ? norm.split(' ') : [];
  }

  function diceSimilarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const bigrams = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const bg = a.slice(i, i + 2);
      bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
    }
    let hits = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const bg = b.slice(i, i + 2);
      const c = bigrams.get(bg) || 0;
      if (c > 0) {
        bigrams.set(bg, c - 1);
        hits++;
      }
    }
    return (2 * hits) / (a.length + b.length - 2);
  }

  function getAssociatedLabelText(el) {
    const parts = [];
    if (el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) parts.push(lbl.textContent || '');
    }
    const parentLabel = el.closest('label');
    if (parentLabel) parts.push(parentLabel.textContent || '');
    return parts.join(' ').trim();
  }

  function isForbiddenElement(el, combinedMeta) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'button') return true;
    if (['submit', 'button', 'reset', 'password', 'hidden', 'file', 'image'].includes(type)) {
      return true;
    }
    if (PINCODE_ALLOW_PATTERN.test(combinedMeta)) {
      return false;
    }
    return SENSITIVE_PATTERN.test(combinedMeta);
  }

  function isVisible(el) {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  }

  // Score candidate metadata against pattern:
  // exact word/phrase match > multi-word phrase match > substring match
  function scoreFieldCandidate(patterns, candidateMeta) {
    const sources = [
      { text: candidateMeta.label, weight: 15 },
      { text: candidateMeta.name, weight: 10 },
      { text: candidateMeta.id, weight: 10 },
      { text: candidateMeta.placeholder, weight: 5 }
    ];

    let bestScore = 0;

    for (const rawPattern of patterns) {
      const patNorm = normalizeText(rawPattern);
      const patTokens = tokenize(rawPattern);
      if (!patNorm || patTokens.length === 0) continue;

      for (const src of sources) {
        const srcNorm = normalizeText(src.text);
        if (!srcNorm) continue;
        const srcTokens = tokenize(src.text);

        if (srcNorm === patNorm) {
          // Exact full-phrase match
          bestScore = Math.max(bestScore, 100 + patTokens.length * 5 + src.weight);
        } else if (
          patTokens.length > 1 &&
          srcNorm.includes(patNorm) &&
          patTokens.every((t) => srcTokens.includes(t))
        ) {
          // Phrase match on exact token boundaries
          bestScore = Math.max(bestScore, 80 + patTokens.length * 5 + src.weight);
        } else if (patTokens.length === 1 && srcTokens.includes(patTokens[0])) {
          // Exact single-word token match
          bestScore = Math.max(bestScore, 70 + src.weight);
        } else if (patTokens.every((t) => srcTokens.includes(t))) {
          // All words present as exact tokens (unordered)
          bestScore = Math.max(bestScore, 60 + patTokens.length * 4 + src.weight);
        } else if (srcNorm.includes(patNorm)) {
          // Substring match fallback
          bestScore = Math.max(bestScore, 20 + Math.min(10, patNorm.length) + src.weight);
        }
      }
    }

    return bestScore;
  }

  function matchSelectOption(el, value) {
    const targetNorm = normalizeText(value);
    const targetAlias = OPTION_ALIASES[targetNorm] || targetNorm;

    let bestOpt = null;
    let bestOptScore = 0;

    for (const opt of Array.from(el.options)) {
      if (opt.disabled) continue;
      const valNorm = normalizeText(opt.value);
      const txtNorm = normalizeText(opt.textContent);
      if (!valNorm && !txtNorm) continue;

      let score = 0;
      if (valNorm === targetNorm || txtNorm === targetNorm) {
        score = 100;
      } else if (valNorm === targetAlias || txtNorm === targetAlias) {
        score = 95;
      } else if (
        txtNorm.includes(targetNorm) ||
        targetNorm.includes(txtNorm) ||
        txtNorm.includes(targetAlias)
      ) {
        score = 75;
      } else {
        const sim = Math.max(
          diceSimilarity(txtNorm, targetNorm),
          diceSimilarity(txtNorm, targetAlias),
          diceSimilarity(valNorm, targetNorm)
        );
        if (sim >= 0.55) {
          score = Math.round(sim * 70);
        }
      }

      if (score > bestOptScore) {
        bestOptScore = score;
        bestOpt = opt;
      }
    }

    return bestOpt;
  }

  function setControlledValue(el, value) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'select') {
      const option = matchSelectOption(el, value);
      if (!option) return false;
      const selectDesc = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value');
      if (selectDesc?.set) {
        selectDesc.set.call(el, option.value);
      } else {
        el.value = option.value;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    }

    const proto =
      tag === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    const lastValue = el.value;

    el.dispatchEvent(new Event('focus', { bubbles: true }));
    if (descriptor?.set) {
      descriptor.set.call(el, String(value));
    } else {
      el.value = String(value);
    }

    // Notify React 16/17/18 _valueTracker so controlled components detect the change
    if (el._valueTracker) {
      el._valueTracker.setValue(lastValue);
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function showOnPageBanner(filled, total) {
    if (window !== window.top) return;
    let banner = document.getElementById('jansahayak-fill-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'jansahayak-fill-banner';
      banner.style.cssText =
        'position:fixed;top:14px;right:14px;z-index:2147483647;background:#0E0E0E;color:#FFFFFF;padding:12px 16px;border-radius:999px;font-family:system-ui,-apple-system,sans-serif;font-size:14px;font-weight:600;box-shadow:0 12px 32px rgba(14,14,14,0.2);display:flex;align-items:center;gap:12px;';
      document.body.appendChild(banner);
    }
    banner.textContent = `Filled ${filled} of ${total}. Please verify before submitting`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.style.cssText =
      'background:transparent;border:none;color:#FFFFFF;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;';
    closeBtn.addEventListener('click', () => banner.remove());
    banner.appendChild(closeBtn);
  }

  function runFill({ draft, scheme, fieldMap = {}, showBanner = true }) {
    const fields = draft?.fields || {};
    const requiredKeys = scheme?.requiredFields || Object.keys(fields);

    const candidates = Array.from(document.querySelectorAll('input, select, textarea'))
      .map((el) => {
        if (!isVisible(el) || el.disabled || el.readOnly) return null;
        const meta = {
          label: getAssociatedLabelText(el),
          name: el.getAttribute('name') || '',
          id: el.id || '',
          placeholder: el.getAttribute('placeholder') || ''
        };
        const combined = `${meta.label} ${meta.name} ${meta.id} ${meta.placeholder}`;
        if (isForbiddenElement(el, combined)) return null;
        return { el, meta };
      })
      .filter(Boolean);

    // Build global scored assignments so best match wins (never blind first-match)
    const pairs = [];
    for (const key of requiredKeys) {
      const val = fields[key];
      if (val === undefined || val === null || val === '') continue;
      const patterns = fieldMap[key] || [key.replace(/_/g, ' '), key];

      candidates.forEach((cand, candIdx) => {
        const score = scoreFieldCandidate(patterns, cand.meta);
        if (score > 0) {
          pairs.push({ key, val, candIdx, score });
        }
      });
    }

    pairs.sort((a, b) => b.score - a.score);

    const usedKeys = new Set();
    const usedCandidates = new Set();
    let filledCount = 0;

    for (const pair of pairs) {
      if (usedKeys.has(pair.key) || usedCandidates.has(pair.candIdx)) continue;
      const el = candidates[pair.candIdx].el;
      if (setControlledValue(el, pair.val)) {
        usedKeys.add(pair.key);
        usedCandidates.add(pair.candIdx);
        el.style.outline = '';
        filledCount += 1;
      }
    }

    // Outline unmatched candidate inputs in orange
    candidates.forEach((cand, idx) => {
      if (!usedCandidates.has(idx)) {
        cand.el.style.outline = '3px solid #f97316';
        cand.el.style.outlineOffset = '2px';
      }
    });

    if (showBanner) {
      showOnPageBanner(filledCount, requiredKeys.length);
    }

    return {
      filled: filledCount,
      total: requiredKeys.length,
      unmatched: candidates.length - usedCandidates.size
    };
  }

  window.__janSahayakFill = runFill;
  window.__janSahayakShowBanner = showOnPageBanner;

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage && !window.__janSahayakListenerAdded) {
    window.__janSahayakListenerAdded = true;
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || message.type !== 'JANSAHAYAK_FILL') return;
      const res = runFill({ ...message, showBanner: true });
      sendResponse(res);
    });
  }
})();
