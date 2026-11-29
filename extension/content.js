(() => {
  if (window.__janSahayakInjected) return;
  window.__janSahayakInjected = true;

  const SENSITIVE_PATTERN = /\b(captcha|otp|pin|login|sign\s*in|password|passcode|submit|verify)\b/i;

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
    if (SENSITIVE_PATTERN.test(combinedMeta)) {
      return true;
    }
    return false;
  }

  function isVisible(el) {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  }

  function setNativeValue(el, value) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'select') {
      const targetLower = String(value).trim().toLowerCase();
      const option = Array.from(el.options).find(
        (opt) =>
          opt.value.toLowerCase() === targetLower ||
          opt.textContent.trim().toLowerCase() === targetLower ||
          opt.textContent.trim().toLowerCase().includes(targetLower)
      );
      if (!option) return false;
      el.value = option.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    const proto =
      tag === 'textarea' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, String(value));
    } else {
      el.value = String(value);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== 'JANSAHAYAK_FILL') return;

    const { draft, scheme, fieldMap = {} } = message;
    const fields = draft?.fields || {};
    const requiredKeys = scheme?.requiredFields || Object.keys(fields);

    const candidateElements = Array.from(document.querySelectorAll('input, select, textarea')).filter(
      (el) => {
        if (!isVisible(el) || el.disabled || el.readOnly) return false;
        const meta = [
          getAssociatedLabelText(el),
          el.getAttribute('name') || '',
          el.id || '',
          el.getAttribute('placeholder') || ''
        ].join(' ');
        return !isForbiddenElement(el, meta);
      }
    );

    const matchedElements = new Set();
    let filledCount = 0;

    for (const key of requiredKeys) {
      const val = fields[key];
      if (val === undefined || val === null || val === '') continue;

      const patterns = fieldMap[key] || [key.replace(/_/g, ' '), key];

      for (const el of candidateElements) {
        if (matchedElements.has(el)) continue;

        const labelText = getAssociatedLabelText(el).toLowerCase();
        const nameAttr = (el.getAttribute('name') || '').toLowerCase();
        const idAttr = (el.id || '').toLowerCase();
        const placeholderAttr = (el.getAttribute('placeholder') || '').toLowerCase();
        const combined = `${labelText} ${nameAttr} ${idAttr} ${placeholderAttr}`;

        const hit = patterns.some((p) => combined.includes(String(p).toLowerCase()));
        if (hit) {
          const didSet = setNativeValue(el, val);
          if (didSet) {
            matchedElements.add(el);
            el.style.outline = '';
            filledCount += 1;
            break;
          }
        }
      }
    }

    // Outline unmatched form inputs in orange
    for (const el of candidateElements) {
      if (!matchedElements.has(el)) {
        el.style.outline = '3px solid #f97316';
        el.style.outlineOffset = '2px';
      }
    }

    sendResponse({
      filled: filledCount,
      total: requiredKeys.length
    });
  });
})();
