const UNISON_TRANSLATE_URL = 'https://unison.betterlyrics.org/translate';
const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';
const CACHE_KEY = 'brio_lyrics_trans_v2';

export const TRANSLATION_LANGUAGES = [
  { code: 'none', label: 'None' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ar', label: 'Arabic' },
];

export function hashLyricsLines(lines = []) {
  let h = 2166136261;
  for (const line of lines) {
    const str = String(line?.text || '');
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  }
  return (h >>> 0).toString(36);
}

function loadCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCache(key, value) {
  try {
    const cache = loadCache();
    cache[key] = value;
    const keys = Object.keys(cache);
    if (keys.length > 40) {
      delete cache[keys[0]];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

async function translateSingleLineGoogle(text, targetLang) {
  const clean = String(text || '').trim();
  if (!clean) return { text: null, detectedLang: null };
  const url = `${GOOGLE_TRANSLATE_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url);
  if (!res.ok) return { text: null, detectedLang: null };
  const data = await res.json();
  const translated = Array.isArray(data?.[0])
    ? data[0].map((chunk) => chunk?.[0] || '').join('').trim()
    : '';
  return {
    text: translated || null,
    detectedLang: data?.[2] || null,
  };
}

async function translateViaGoogle(texts, targetLang) {
  const safeLines = texts.map((t) => String(t || '').replace(/\r?\n+/g, ' ').trim());
  const joined = safeLines.join('\n');
  const url = `${GOOGLE_TRANSLATE_URL}?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google translate failed (${res.status})`);
  const data = await res.json();
  const detectedLang = data?.[2] || null;

  const translatedJoined = Array.isArray(data?.[0])
    ? data[0].map((chunk) => chunk?.[0] || '').join('')
    : '';
  const splitLines = translatedJoined.split(/\r?\n/);

  if (splitLines.length === safeLines.length) {
    return {
      detectedLang,
      trans: splitLines.map((s) => s.trim() || null),
      roman: safeLines.map(() => null),
    };
  }

  // Fallback: translate in small parallel batches so line alignment is always 1-to-1
  const out = new Array(safeLines.length).fill(null);
  const BATCH = 8;
  for (let start = 0; start < safeLines.length; start += BATCH) {
    const slice = safeLines.slice(start, start + BATCH);
    const results = await Promise.all(
      slice.map((line) => translateSingleLineGoogle(line, targetLang).catch(() => ({ text: null }))),
    );
    results.forEach((r, idx) => {
      out[start + idx] = r.text;
    });
  }

  return {
    detectedLang,
    trans: out,
    roman: safeLines.map(() => null),
  };
}

export async function translateLyricsLines(
  lines = [],
  { targetLang = 'en', fallbackLang = 'none' } = {},
) {
  if (!lines.length || !targetLang || targetLang === 'none') return null;

  const linesHash = hashLyricsLines(lines);
  const cacheKey = `${linesHash}:${targetLang}:${fallbackLang}`;
  const cached = loadCache()[cacheKey];
  if (cached?.trans?.length === lines.length) {
    return cached;
  }

  const texts = lines.map((l) => String(l.text || ''));
  let result = null;

  try {
    const res = await fetch(UNISON_TRANSLATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines: texts, targetLanguage: targetLang }),
    });
    if (res.ok) {
      const payload = await res.json();
      if (Array.isArray(payload?.translations) && payload.translations.length === texts.length) {
        result = {
          detectedLang: payload.detectedLanguage || null,
          trans: payload.translations.map((t) => t || null),
          roman: Array.isArray(payload.romanizations)
            ? payload.romanizations.map((r) => r || null)
            : texts.map(() => null),
        };
      }
    }
  } catch {
    // Fall back to Google gtx below
  }

  if (!result) {
    result = await translateViaGoogle(texts, targetLang);
  }

  if (
    fallbackLang &&
    fallbackLang !== 'none' &&
    fallbackLang !== targetLang &&
    result.detectedLang &&
    result.detectedLang.toLowerCase().startsWith(targetLang.toLowerCase())
  ) {
    result = await translateViaGoogle(texts, fallbackLang);
  }

  saveCache(cacheKey, result);
  return result;
}
