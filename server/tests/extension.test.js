import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function createFakeDom(elementsSpec) {
  const elements = elementsSpec.map((spec) => {
    const attrs = { ...(spec.attrs || {}) };
    const el = {
      tagName: (spec.tag || 'INPUT').toUpperCase(),
      id: attrs.id || '',
      value: spec.value || '',
      disabled: Boolean(spec.disabled),
      readOnly: Boolean(spec.readOnly),
      offsetParent: spec.hidden ? null : {},
      style: {},
      options: (spec.options || []).map((o) => ({
        value: o.value,
        textContent: o.text,
        disabled: Boolean(o.disabled)
      })),
      dispatched: [],
      _valueTracker: {
        last: null,
        setValue(v) {
          this.last = v;
        }
      },
      getAttribute(k) {
        return k in attrs ? attrs[k] : null;
      },
      closest(sel) {
        if (sel === 'label' && spec.parentLabel) {
          return { textContent: spec.parentLabel };
        }
        return null;
      },
      dispatchEvent(ev) {
        this.dispatched.push(ev.type);
      }
    };
    return el;
  });

  const labelMap = new Map();
  elementsSpec.forEach((spec) => {
    if (spec.forLabel && spec.attrs?.id) {
      labelMap.set(spec.attrs.id, { textContent: spec.forLabel });
    }
  });

  const bannerNodes = new Map();
  const body = {
    children: [],
    appendChild(node) {
      this.children.push(node);
      if (node.id) bannerNodes.set(node.id, node);
    }
  };

  function makeNode() {
    return {
      id: '',
      textContent: '',
      style: { cssText: '' },
      children: [],
      appendChild(c) {
        this.children.push(c);
      },
      addEventListener() {},
      remove() {}
    };
  }

  const document = {
    body,
    querySelectorAll(sel) {
      if (sel === 'input, select, textarea') return elements;
      return [];
    },
    querySelector(sel) {
      const m = sel.match(/^label\[for="(.+)"\]$/);
      if (m) return labelMap.get(m[1]) || null;
      return null;
    },
    getElementById(id) {
      return bannerNodes.get(id) || null;
    },
    createElement() {
      return makeNode();
    }
  };

  const windowObj = {
    top: null,
    document,
    HTMLInputElement: { prototype: {} },
    HTMLTextAreaElement: { prototype: {} },
    HTMLSelectElement: { prototype: {} },
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    getComputedStyle() {
      return { display: 'block', visibility: 'visible' };
    }
  };
  windowObj.top = windowObj;

  return { windowObj, document, elements, bannerNodes };
}

function loadContentScript(fakeDom) {
  const code = fs.readFileSync(new URL('../../extension/content.js', import.meta.url), 'utf8');
  const context = vm.createContext({
    window: fakeDom.windowObj,
    document: fakeDom.document,
    CSS: { escape: (s) => s },
    Event: fakeDom.windowObj.Event,
    console
  });
  vm.runInContext(code, context);
  return fakeDom.windowObj.__janSahayakFill;
}

test('Extension: allows pincode, skips captcha/otp/password/login/submit, picks best scored input, fuzzy-matches select, shows banner', () => {
  const fieldMap = JSON.parse(
    fs.readFileSync(new URL('../../extension/fieldMap.json', import.meta.url), 'utf8')
  );

  const dom = createFakeDom([
    { tag: 'input', attrs: { id: 'father', name: 'father_name', placeholder: 'Father Name' } },
    { tag: 'input', attrs: { id: 'appName', name: 'applicant_name', placeholder: 'Applicant Name' } },
    { tag: 'input', attrs: { id: 'pin', name: 'pincode', placeholder: 'PIN Code' } },
    { tag: 'input', attrs: { id: 'captcha', name: 'captcha_code', placeholder: 'Enter Captcha' } },
    { tag: 'input', attrs: { id: 'otp', name: 'otp_input', placeholder: 'OTP' } },
    { tag: 'input', attrs: { id: 'pass', type: 'password', name: 'password' } },
    { tag: 'input', attrs: { id: 'sub', type: 'submit', value: 'Submit' } },
    {
      tag: 'select',
      attrs: { id: 'stateSel', name: 'state' },
      options: [
        { value: '', text: 'Select' },
        { value: 'CG', text: 'Chhattisgarh' },
        { value: 'MP', text: 'Madhya Pradesh' }
      ]
    },
    {
      tag: 'select',
      attrs: { id: 'catSel', name: 'category' },
      options: [
        { value: '', text: 'Select' },
        { value: 'OBC', text: 'Other Backward Class' },
        { value: 'SC', text: 'Scheduled Caste' }
      ]
    },
    { tag: 'input', attrs: { id: 'distHindi', name: 'jila_field' }, forLabel: 'जिला' },
    { tag: 'input', attrs: { id: 'extraField', name: 'village_ward', placeholder: 'Village' } }
  ]);

  const runFill = loadContentScript(dom);
  const res = runFill({
    draft: {
      fields: {
        name: 'Ramesh Kumar',
        pincode: '492001',
        state: 'Chhattisgarh',
        category: 'Other Backward Class',
        district: 'Raipur',
        land_acres: 1.5
      }
    },
    scheme: {
      id: 'pm-kisan',
      requiredFields: ['name', 'pincode', 'state', 'category', 'district', 'land_acres']
    },
    fieldMap: fieldMap['pm-kisan'],
    showBanner: true
  });

  // 1. Picks 'applicant_name' (exact phrase) over 'father_name' (substring 'name')!
  assert.equal(dom.elements[0].value, '');
  assert.equal(dom.elements[1].value, 'Ramesh Kumar');
  // 2. Allows & fills pincode
  assert.equal(dom.elements[2].value, '492001');
  // 3. Never touches captcha, otp, password, submit
  assert.equal(dom.elements[3].value, '');
  assert.equal(dom.elements[4].value, '');
  assert.equal(dom.elements[5].value, '');
  // 4. Fuzzy-matches select options
  assert.equal(dom.elements[7].value, 'CG');
  assert.equal(dom.elements[8].value, 'OBC');
  // 5. Matches Devanagari Hindi label 'जिला'
  assert.equal(dom.elements[9].value, 'Raipur');
  // 6. Outlines unmatched visible input in orange
  assert.match(dom.elements[10].style.outline, /#f97316/);
  // 7. Shows on-page banner
  const banner = dom.bannerNodes.get('jansahayak-fill-banner');
  assert.ok(banner);
  assert.match(banner.textContent, /Filled 5 of 6\. Please verify before submitting/);
  assert.equal(res.filled, 5);
  assert.equal(res.total, 6);
});
