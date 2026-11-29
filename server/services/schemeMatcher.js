const OCCUPATION_SYNONYMS = {
  kisan: 'farmer',
  krishi: 'farmer',
  kheti: 'farmer',
  cultivator: 'farmer',
  agriculture: 'farmer',
  farmer: 'farmer',
  majdoor: 'daily-wage worker',
  mazdoor: 'daily-wage worker',
  labour: 'daily-wage worker',
  labourer: 'daily-wage worker',
  'daily wage': 'daily-wage worker',
  'daily-wage': 'daily-wage worker',
  'daily-wage worker': 'daily-wage worker',
  shramik: 'daily-wage worker',
  vidyarthi: 'student',
  student: 'student',
  college: 'student',
  school: 'student',
  padhai: 'student',
  karigar: 'artisan',
  artisan: 'artisan',
  craftsperson: 'artisan',
  darzi: 'tailor',
  tailor: 'tailor',
  lohar: 'blacksmith',
  blacksmith: 'blacksmith',
  sunar: 'goldsmith',
  goldsmith: 'goldsmith',
  kumhar: 'potter',
  potter: 'potter',
  mochi: 'cobbler',
  cobbler: 'cobbler',
  nai: 'barber',
  barber: 'barber',
  dhobi: 'washerman',
  washerman: 'washerman',
  mistri: 'mason',
  mason: 'mason',
  bunkar: 'weaver',
  weaver: 'weaver',
  badhai: 'carpenter',
  carpenter: 'carpenter',
  dukandar: 'shopkeeper',
  shopkeeper: 'shopkeeper',
  vyapari: 'business',
  business: 'business',
  vendor: 'vendor',
  entrepreneur: 'entrepreneur',
  'self-employed': 'self-employed'
};

const STATE_ALIASES = {
  cg: 'chhattisgarh',
  chhattisgarh: 'chhattisgarh',
  chattisgarh: 'chhattisgarh',
  mp: 'madhya pradesh',
  'madhya pradesh': 'madhya pradesh',
  up: 'uttar pradesh',
  'uttar pradesh': 'uttar pradesh',
  rj: 'rajasthan',
  rajasthan: 'rajasthan',
  br: 'bihar',
  bihar: 'bihar',
  jh: 'jharkhand',
  jharkhand: 'jharkhand',
  od: 'odisha',
  orissa: 'odisha',
  odisha: 'odisha',
  mh: 'maharashtra',
  maharashtra: 'maharashtra'
};

const SCHEME_KEYWORDS = {
  'pm-kisan': ['pm kisan', 'pm-kisan', 'kisan samman', 'kisan nidhi', 'kisan yojana', 'kisan'],
  'pmay-g': ['pmay', 'pmay-g', 'awas', 'awaas', 'ghar yojana', 'pradhan mantri awas'],
  'pm-jay': ['ayushman', 'pmjay', 'pm-jay', 'pm jay', 'health card', 'ilaj', 'bima'],
  'sukanya-samriddhi': ['sukanya', 'samriddhi', 'beti yojana', 'ssy'],
  'mahtari-vandan': ['mahtari', 'mahtari vandan', 'mahtari bandan', 'mahatari', 'chhattisgarh mahila'],
  'pm-mudra': ['mudra', 'pmmy', 'business loan', 'karz', 'udyam loan'],
  'post-matric-scholarship': ['scholarship', 'post matric', 'post-matric', 'chhatravritti', 'nsp'],
  'pm-ujjwala': ['ujjwala', 'ujwala', 'pmuy', 'gas yojana', 'lpg', 'cylinder'],
  'atal-pension': ['atal', 'pension', 'apy', 'budhapa pension'],
  'pm-vishwakarma': ['vishwakarma', 'karigar yojana', 'mistri yojana', 'craftsman']
};

export function normalizeGender(val) {
  if (!val || typeof val !== 'string') return null;
  const g = val.trim().toLowerCase();
  if (['female', 'f', 'woman', 'girl', 'mahila', 'aurat', 'ladki', 'stri'].includes(g)) {
    return 'female';
  }
  if (['male', 'm', 'man', 'boy', 'purush', 'aadmi', 'ladka'].includes(g)) {
    return 'male';
  }
  if (['other', 'transgender', 'non-binary'].includes(g)) {
    return 'other';
  }
  return g;
}

export function normalizeState(val) {
  if (!val || typeof val !== 'string') return null;
  const s = val.trim().toLowerCase();
  return STATE_ALIASES[s] || s;
}

export function normalizeOccupation(val) {
  if (!val || typeof val !== 'string') return null;
  const raw = val.trim().toLowerCase();
  if (OCCUPATION_SYNONYMS[raw]) return OCCUPATION_SYNONYMS[raw];
  for (const [key, canonical] of Object.entries(OCCUPATION_SYNONYMS)) {
    if (raw.includes(key)) return canonical;
  }
  return raw;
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
    const count = bigrams.get(bg) || 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      hits++;
    }
  }
  return (2 * hits) / (a.length + b.length - 2);
}

export function fuzzyMatchScheme(query, schemes) {
  if (!query || typeof query !== 'string') {
    return { bestMatch: null, candidates: [] };
  }
  const clean = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\b(yojana|scheme|form|apply|bharna|hai|ka|ki|ke)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) {
    return { bestMatch: null, candidates: [] };
  }

  const scored = schemes.map((scheme) => {
    const idNorm = scheme.id.toLowerCase();
    const nameNorm = scheme.name.toLowerCase();
    const keywords = SCHEME_KEYWORDS[scheme.id] || [];

    let score = 0;
    if (clean === idNorm || nameNorm.includes(clean)) {
      score = Math.max(score, 1.0);
    }
    for (const kw of keywords) {
      if (clean.includes(kw) || kw.includes(clean)) {
        score = Math.max(score, 0.92);
      } else {
        score = Math.max(score, diceSimilarity(clean, kw));
      }
    }
    score = Math.max(score, diceSimilarity(clean, idNorm), diceSimilarity(clean, nameNorm));

    return { scheme, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const candidates = scored.filter((item) => item.score >= 0.45).slice(0, 5);
  const bestMatch = candidates.length > 0 && candidates[0].score >= 0.55 ? candidates[0].scheme : null;

  return {
    bestMatch,
    candidates: candidates.map((c) => c.scheme)
  };
}

export function filterAndScoreSchemes(profile = {}, schemes = []) {
  const age = profile.age !== null && profile.age !== undefined && profile.age !== '' ? Number(profile.age) : null;
  const income =
    profile.annual_income !== null && profile.annual_income !== undefined && profile.annual_income !== ''
      ? Number(profile.annual_income)
      : null;
  const gender = normalizeGender(profile.gender);
  const state = normalizeState(profile.state);
  const occupation = normalizeOccupation(profile.occupation);

  const eligible = [];

  for (const scheme of schemes) {
    let excluded = false;
    let score = 0;
    const matchedCriteria = [];

    // 1. Age criteria
    if (age !== null && Number.isFinite(age)) {
      if (scheme.minAge !== null && scheme.minAge !== undefined && age < scheme.minAge) {
        excluded = true;
      }
      if (scheme.maxAge !== null && scheme.maxAge !== undefined && age > scheme.maxAge) {
        excluded = true;
      }
      if (!excluded && (scheme.minAge !== null || scheme.maxAge !== null)) {
        score += 1;
        matchedCriteria.push('age');
      }
    }

    // 2. Income criteria
    if (!excluded && income !== null && Number.isFinite(income)) {
      if (scheme.maxIncome !== null && scheme.maxIncome !== undefined) {
        if (income > scheme.maxIncome) {
          excluded = true;
        } else {
          score += 1;
          matchedCriteria.push('annual_income');
        }
      }
    }

    // 3. Gender criteria
    if (!excluded && gender) {
      if (scheme.gender) {
        if (gender !== scheme.gender.toLowerCase()) {
          excluded = true;
        } else {
          score += 1;
          matchedCriteria.push('gender');
        }
      }
    }

    // 4. State criteria
    if (!excluded && state) {
      if (Array.isArray(scheme.states) && scheme.states.length > 0) {
        const stateMatch = scheme.states.some((s) => normalizeState(s) === state);
        if (!stateMatch) {
          excluded = true;
        } else {
          score += 1;
          matchedCriteria.push('state');
        }
      }
    }

    // 5. Occupation criteria
    if (!excluded && occupation) {
      if (Array.isArray(scheme.occupations) && scheme.occupations.length > 0) {
        const occMatch = scheme.occupations.some((o) => {
          const normSchemeOcc = normalizeOccupation(o);
          return normSchemeOcc === occupation || occupation.includes(normSchemeOcc) || normSchemeOcc.includes(occupation);
        });
        if (!occMatch) {
          excluded = true;
        } else {
          score += 1;
          matchedCriteria.push('occupation');
        }
      }
    }

    if (!excluded) {
      eligible.push({ scheme, score, matchedCriteria });
    }
  }

  eligible.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.matchedCriteria.length - a.matchedCriteria.length;
  });

  return eligible.slice(0, 5);
}
