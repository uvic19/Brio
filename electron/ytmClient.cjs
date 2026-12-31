const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { app, safeStorage } = require('electron');

const YTM_ORIGIN = 'https://music.youtube.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ANDROID_VR_VERSION = '1.73.21';
const CLIENT_META_TTL_MS = 24 * 60 * 60 * 1000;

let parserPromise = null;
function getParser() {
  if (!parserPromise) {
    parserPromise = import('../src/services/ytmParser.js');
  }
  return parserPromise;
}

function getSessionFilePath() {
  return path.join(app.getPath('userData'), 'ytm-session.enc');
}

function getClientMetaPath() {
  return path.join(app.getPath('userData'), 'ytm-client-meta.json');
}

function loadSavedSession() {
  const filePath = getSessionFilePath();
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath);
    const jsonText = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(raw)
      : raw.toString('utf8');
    const parsed = JSON.parse(jsonText);
    if (!parsed?.cookie || !parsed?.sapisid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(sessionPayload) {
  const filePath = getSessionFilePath();
  const serialized = JSON.stringify({
    cookie: sessionPayload.cookie,
    sapisid: sessionPayload.sapisid,
    savedAt: Date.now(),
  });
  const buf = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(serialized)
    : Buffer.from(serialized, 'utf8');
  fs.writeFileSync(filePath, buf);
}

function clearSavedSession() {
  const filePath = getSessionFilePath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function computeSapisidHash(sapisid, origin = YTM_ORIGIN) {
  const ts = Math.floor(Date.now() / 1000);
  const hash = crypto
    .createHash('sha1')
    .update(`${ts} ${sapisid} ${origin}`)
    .digest('hex');
  return `SAPISIDHASH ${ts}_${hash}`;
}

let cachedMeta = null;
async function getWebRemixMeta() {
  if (cachedMeta && Date.now() - cachedMeta.fetchedAt < CLIENT_META_TTL_MS) {
    return cachedMeta;
  }
  const metaPath = getClientMetaPath();
  if (!cachedMeta && fs.existsSync(metaPath)) {
    try {
      const disk = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (disk?.clientVersion && Date.now() - disk.fetchedAt < CLIENT_META_TTL_MS) {
        cachedMeta = disk;
        return cachedMeta;
      }
    } catch {
      // Refresh from network
    }
  }

  const { FALLBACK_WEB_REMIX_VERSION } = await getParser();
  let clientVersion = FALLBACK_WEB_REMIX_VERSION;
  let visitorData = '';
  try {
    const res = await fetch(YTM_ORIGIN, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'SOCS=CAISAiAD',
      },
    });
    if (res.ok) {
      const html = await res.text();
      const verMatch = html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/);
      const visMatch = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/);
      if (verMatch?.[1]) clientVersion = verMatch[1];
      if (visMatch?.[1]) visitorData = visMatch[1];
    }
  } catch {
    // Use fallback version offline
  }

  cachedMeta = { clientVersion, visitorData, fetchedAt: Date.now() };
  try {
    fs.writeFileSync(metaPath, JSON.stringify(cachedMeta));
  } catch {
    // Ignore disk write failure
  }
  return cachedMeta;
}

async function callWebRemix(endpoint, body = {}, { hl = 'en', gl = 'US' } = {}) {
  const { buildWebRemixContext } = await getParser();
  const meta = await getWebRemixMeta();
  const session = loadSavedSession();
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': USER_AGENT,
    Origin: YTM_ORIGIN,
    Referer: `${YTM_ORIGIN}/`,
    'X-Origin': YTM_ORIGIN,
    'X-YouTube-Client-Name': '67',
    'X-YouTube-Client-Version': meta.clientVersion,
  };

  if (session?.cookie && session?.sapisid) {
    headers.Cookie = session.cookie;
    headers.Authorization = computeSapisidHash(session.sapisid);
  } else {
    headers.Cookie = 'SOCS=CAISAiAD';
    if (meta.visitorData) headers['X-Goog-Visitor-Id'] = meta.visitorData;
  }

  const payload = {
    ...body,
    context: buildWebRemixContext({
      clientVersion: meta.clientVersion,
      hl,
      gl,
      visitorData: session ? '' : meta.visitorData,
    }),
  };

  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = await fetch(`${YTM_ORIGIN}/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    lastStatus = res.status;
    if (res.ok) return res.json();
    if (res.status === 403 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 300));
      continue;
    }
    throw new Error(`YouTube Music ${endpoint} failed (${res.status})`);
  }
  throw new Error(`YouTube Music ${endpoint} failed (${lastStatus})`);
}

async function callAndroidVr(endpoint, body = {}) {
  const payload = {
    ...body,
    context: {
      client: {
        clientName: 'ANDROID_VR',
        clientVersion: ANDROID_VR_VERSION,
        deviceMake: 'Pico',
        deviceModel: 'A8110',
        osName: 'Android',
        osVersion: '10',
        androidSdkVersion: 29,
        hl: 'en',
        gl: 'US',
      },
    },
  };
  const res = await fetch(
    `https://youtubei.googleapis.com/youtubei/v1/${endpoint}?prettyPrint=false`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': `com.google.android.apps.youtube.vr.pico/${ANDROID_VR_VERSION} (Linux; U; Android 10; A8110 Build/QKQ1) gzip`,
        'X-YouTube-Client-Name': '28',
        'X-YouTube-Client-Version': ANDROID_VR_VERSION,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(`ANDROID_VR ${endpoint} failed (${res.status})`);
  }
  return res.json();
}

async function resolveAndroidVrAudioStream(videoId) {
  const { isOriginalAudioFormat } = await getParser();
  const data = await callAndroidVr('player', {
    videoId,
    contentCheckOk: true,
    racyCheckOk: true,
  });
  const formats = (data?.streamingData?.adaptiveFormats || [])
    .filter((f) => f?.mimeType?.includes('audio/') && f.url)
    .filter((f) => isOriginalAudioFormat(f))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  const best = formats[0];
  if (!best?.url) return null;
  return {
    url: best.url,
    mimeType: best.mimeType.split(';')[0] || 'audio/mp4',
    expiresAt: Date.now() + 5 * 60 * 60 * 1000,
  };
}

const VISIONOS_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const IOS_PRODUCER_UA =
  'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)';

let cachedVisitor = { value: '', expiresAt: 0 };

async function getVisitorData() {
  if (cachedVisitor.value && cachedVisitor.expiresAt > Date.now()) {
    return cachedVisitor.value;
  }
  const res = await fetch('https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': VISIONOS_UA },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20250101.00.00' } } }),
  });
  if (!res.ok) return '';
  const data = await res.json();
  const value = data?.responseContext?.visitorData || '';
  if (value) {
    cachedVisitor = { value, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
  }
  return value;
}

async function fetchPlayerWithClient(videoId, visitorData, client) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': client.ua,
      'X-YouTube-Client-Name': client.id,
      'X-YouTube-Client-Version': client.version,
      ...(visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {}),
      Origin: 'https://www.youtube.com',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: client.name,
          clientVersion: client.version,
          deviceMake: 'Apple',
          deviceModel: client.model,
          userAgent: client.ua,
          osName: client.os,
          osVersion: client.osVersion,
          hl: 'en',
          gl: 'US',
          ...(visitorData ? { visitorData } : {}),
        },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
  });
  if (!res.ok) return null;
  return res.json();
}

async function resolveVisionOsAudioStream(videoId) {
  const { isOriginalAudioFormat } = await getParser();
  const visitorData = await getVisitorData();
  const clients = [
    {
      name: 'VISIONOS',
      id: '101',
      version: '1.02',
      ua: VISIONOS_UA,
      model: 'RealityDevice17,1',
      os: 'visionOS',
      osVersion: '26.5.23O471',
    },
    {
      name: 'IOS_PRODUCER',
      id: '92',
      version: '0.147.945',
      ua: IOS_PRODUCER_UA,
      model: 'iPhone16,2',
      os: 'iPhone',
      osVersion: '18.3.2.22D82',
    },
  ];

  for (const client of clients) {
    const data = await fetchPlayerWithClient(videoId, visitorData, client);
    if (data?.playabilityStatus?.status !== 'OK') continue;
    const formats = (data?.streamingData?.adaptiveFormats || [])
      .filter((f) => f?.mimeType?.includes('audio/') && f.url)
      .filter((f) => isOriginalAudioFormat(f));

    // Prefer AAC-LC itag 140 (avoids YouTube's 1 MiB cutoff on some Opus streams), then 251, then highest bitrate.
    const preferred =
      formats.find((f) => f.itag === 140) ||
      formats.find((f) => f.itag === 251) ||
      formats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

    if (preferred?.url) {
      return {
        url: preferred.url,
        mimeType: preferred.mimeType.split(';')[0] || 'audio/mp4',
        userAgent: client.ua,
        expiresAt: Date.now() + 5 * 60 * 60 * 1000,
      };
    }
  }
  return null;
}

module.exports = {
  loadSavedSession,
  saveSession,
  clearSavedSession,
  callWebRemix,
  callAndroidVr,
  resolveAndroidVrAudioStream,
  resolveVisionOsAudioStream,
  getParser,
};
